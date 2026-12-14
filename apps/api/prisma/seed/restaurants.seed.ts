import bcrypt from 'bcrypt';
import {
  DietaryType,
  OfferApplicableTo,
  OfferType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PrismaClient,
  RestaurantStaffRole,
  UpsellDiscountType,
  UpsellRecommendationType,
  UpsellTriggerType,
  UserRole,
} from '@prisma/client';
import { SEED_IDS } from './constants';
import {
  seedLoyaltyConfig,
  seedRestaurantSettingsTemplate,
  seedTrialSubscription,
} from './platform.seed';

const BCRYPT_ROUNDS = 10;

/** Development-only asset used to exercise the QR reveal; not a real restaurant's photo. */
const DEV_DISH_IMAGE = '/dev-assets/butter-chicken.webp';

async function upsertOwnerAndStaff(
  prisma: PrismaClient,
  params: {
    ownerId: string;
    staffId: string;
    ownerEmail: string;
    staffEmail: string;
    passwordHash: string;
    restaurantId: string;
  },
): Promise<void> {
  await prisma.user.upsert({
    where: { email: params.ownerEmail },
    create: {
      id: params.ownerId,
      email: params.ownerEmail,
      passwordHash: params.passwordHash,
      role: UserRole.RESTAURANT_OWNER,
      firstName: 'Dev',
      lastName: 'Owner',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
    update: {
      passwordHash: params.passwordHash,
      role: UserRole.RESTAURANT_OWNER,
      isActive: true,
      deletedAt: null,
    },
  });

  await prisma.user.upsert({
    where: { email: params.staffEmail },
    create: {
      id: params.staffId,
      email: params.staffEmail,
      passwordHash: params.passwordHash,
      role: UserRole.RESTAURANT_STAFF,
      firstName: 'Dev',
      lastName: 'Staff',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
    update: {
      passwordHash: params.passwordHash,
      role: UserRole.RESTAURANT_STAFF,
      isActive: true,
      deletedAt: null,
    },
  });

  await prisma.restaurantStaff.upsert({
    where: {
      restaurantId_userId: {
        restaurantId: params.restaurantId,
        userId: params.ownerId,
      },
    },
    create: {
      restaurantId: params.restaurantId,
      userId: params.ownerId,
      role: RestaurantStaffRole.OWNER,
      permissions: [],
      isActive: true,
    },
    update: {
      role: RestaurantStaffRole.OWNER,
      isActive: true,
    },
  });

  await prisma.restaurantStaff.upsert({
    where: {
      restaurantId_userId: {
        restaurantId: params.restaurantId,
        userId: params.staffId,
      },
    },
    create: {
      restaurantId: params.restaurantId,
      userId: params.staffId,
      role: RestaurantStaffRole.STAFF,
      permissions: ['orders:read', 'orders:update', 'menu:read'],
      isActive: true,
    },
    update: {
      role: RestaurantStaffRole.STAFF,
      isActive: true,
    },
  });
}

export async function seedDevelopmentRestaurants(
  prisma: PrismaClient,
  devOwnerPassword: string,
): Promise<void> {
  const passwordHash = await bcrypt.hash(devOwnerPassword, BCRYPT_ROUNDS);

  await seedSpiceGarden(prisma, passwordHash);
  await seedCoastalCafe(prisma, passwordHash);

  console.log('  Development: 2 restaurants with menus, tables, orders, loyalty, offers');
}

async function seedSpiceGarden(
  prisma: PrismaClient,
  passwordHash: string,
): Promise<void> {
  const ids = SEED_IDS.spiceGarden;

  await prisma.restaurant.upsert({
    where: { slug: 'spice-garden-dev' },
    create: {
      id: ids.restaurant,
      name: 'Spice Garden (Dev)',
      slug: 'spice-garden-dev',
      ownerName: 'Raj Sharma',
      email: 'contact@spice-garden-dev.dinely.local',
      phone: '+919876543210',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      description: 'Development fixture — North Indian restaurant.',
      isActive: true,
    },
    update: {
      name: 'Spice Garden (Dev)',
      isActive: true,
      deletedAt: null,
    },
  });

  await upsertOwnerAndStaff(prisma, {
    ownerId: ids.owner,
    staffId: ids.staff,
    ownerEmail: 'owner@spice-garden-dev.dinely.local',
    staffEmail: 'staff@spice-garden-dev.dinely.local',
    passwordHash,
    restaurantId: ids.restaurant,
  });

  await seedRestaurantSettingsTemplate(prisma, ids.restaurant, ids.settings);
  await seedTrialSubscription(prisma, ids.restaurant, ids.subscription);
  await seedLoyaltyConfig(prisma, ids.restaurant, ids.loyaltyConfig);

  await prisma.restaurantTable.upsert({
    where: { id: ids.table1 },
    create: {
      id: ids.table1,
      restaurantId: ids.restaurant,
      name: 'Table 1',
      capacity: 4,
      sortOrder: 1,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.restaurantTable.upsert({
    where: { id: ids.table2 },
    create: {
      id: ids.table2,
      restaurantId: ids.restaurant,
      name: 'Table 2',
      capacity: 2,
      sortOrder: 2,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.qrCode.upsert({
    where: { token: 'seed-qr-spice-garden-table-1' },
    create: {
      id: ids.qr1,
      restaurantId: ids.restaurant,
      tableId: ids.table1,
      token: 'seed-qr-spice-garden-table-1',
      isActive: true,
    },
    update: { isActive: true, revokedAt: null },
  });

  await prisma.qrCode.upsert({
    where: { token: 'seed-qr-spice-garden-table-2' },
    create: {
      id: ids.qr2,
      restaurantId: ids.restaurant,
      tableId: ids.table2,
      token: 'seed-qr-spice-garden-table-2',
      isActive: true,
    },
    update: { isActive: true, revokedAt: null },
  });

  await prisma.menuCategory.upsert({
    where: { id: ids.categoryStarters },
    create: {
      id: ids.categoryStarters,
      restaurantId: ids.restaurant,
      name: 'Starters',
      sortOrder: 1,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.menuCategory.upsert({
    where: { id: ids.categoryMains },
    create: {
      id: ids.categoryMains,
      restaurantId: ids.restaurant,
      name: 'Main Course',
      sortOrder: 2,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.menuCategory.upsert({
    where: { id: ids.categoryDrinks },
    create: {
      id: ids.categoryDrinks,
      restaurantId: ids.restaurant,
      name: 'Drinks',
      sortOrder: 3,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.menuItem.upsert({
    where: { id: ids.itemPaneerTikka },
    create: {
      id: ids.itemPaneerTikka,
      restaurantId: ids.restaurant,
      categoryId: ids.categoryStarters,
      name: 'Paneer Tikka',
      description: 'Grilled cottage cheese with spices',
      basePrice: 220,
      dietaryType: DietaryType.veg,
      isAvailable: true,
      sortOrder: 1,
    },
    update: { isAvailable: true, deletedAt: null },
  });

  await prisma.menuItem.upsert({
    where: { id: ids.itemButterChicken },
    create: {
      id: ids.itemButterChicken,
      restaurantId: ids.restaurant,
      categoryId: ids.categoryMains,
      name: 'Butter Chicken',
      description: 'Classic creamy tomato curry',
      basePrice: 320,
      dietaryType: DietaryType.non_veg,
      isAvailable: true,
      isFeatured: true,
      imageUrl: DEV_DISH_IMAGE,
      sortOrder: 1,
    },
    update: { isAvailable: true, deletedAt: null, imageUrl: DEV_DISH_IMAGE },
  });

  await prisma.menuItem.upsert({
    where: { id: ids.itemMasalaChai },
    create: {
      id: ids.itemMasalaChai,
      restaurantId: ids.restaurant,
      categoryId: ids.categoryDrinks,
      name: 'Masala Chai',
      basePrice: 60,
      dietaryType: DietaryType.veg,
      isAvailable: true,
      sortOrder: 1,
    },
    update: { isAvailable: true, deletedAt: null },
  });

  await prisma.variantGroup.upsert({
    where: { id: ids.variantGroupPortion },
    create: {
      id: ids.variantGroupPortion,
      restaurantId: ids.restaurant,
      itemId: ids.itemButterChicken,
      name: 'Portion',
      isRequired: true,
      minSelect: 1,
      maxSelect: 1,
      sortOrder: 1,
    },
    update: { isActive: true },
  });

  await prisma.variant.upsert({
    where: { id: ids.variantRegular },
    create: {
      id: ids.variantRegular,
      restaurantId: ids.restaurant,
      groupId: ids.variantGroupPortion,
      name: 'Regular',
      priceDelta: 0,
      isDefault: true,
      sortOrder: 1,
    },
    update: { isActive: true },
  });

  await prisma.variant.upsert({
    where: { id: ids.variantLarge },
    create: {
      id: ids.variantLarge,
      restaurantId: ids.restaurant,
      groupId: ids.variantGroupPortion,
      name: 'Large',
      priceDelta: 80,
      isDefault: false,
      sortOrder: 2,
    },
    update: { isActive: true },
  });

  await prisma.addonGroup.upsert({
    where: { id: ids.addonGroupExtras },
    create: {
      id: ids.addonGroupExtras,
      restaurantId: ids.restaurant,
      itemId: ids.itemButterChicken,
      name: 'Extras',
      minSelect: 0,
      maxSelect: 3,
      sortOrder: 1,
    },
    update: { isActive: true },
  });

  await prisma.addon.upsert({
    where: { id: ids.addonExtraNaan },
    create: {
      id: ids.addonExtraNaan,
      restaurantId: ids.restaurant,
      groupId: ids.addonGroupExtras,
      name: 'Extra Naan',
      price: 40,
      sortOrder: 1,
    },
    update: { isActive: true },
  });

  await prisma.offer.upsert({
    where: { id: ids.offerWelcome },
    create: {
      id: ids.offerWelcome,
      restaurantId: ids.restaurant,
      name: 'Welcome 10% Off',
      description: '10% off your order',
      type: OfferType.percentage,
      value: 10,
      minOrderAmount: 200,
      maxDiscountAmount: 100,
      applicableTo: OfferApplicableTo.all,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.coupon.upsert({
    where: {
      restaurantId_code: {
        restaurantId: ids.restaurant,
        code: 'SPICE10',
      },
    },
    create: {
      id: ids.couponWelcome,
      restaurantId: ids.restaurant,
      offerId: ids.offerWelcome,
      code: 'SPICE10',
      isActive: true,
    },
    update: { isActive: true },
  });

  await prisma.upsellRule.upsert({
    where: { id: ids.upsellRule },
    create: {
      id: ids.upsellRule,
      restaurantId: ids.restaurant,
      name: 'Suggest chai with mains',
      triggerType: UpsellTriggerType.item_added,
      triggerItemId: ids.itemButterChicken,
      recommendationType: UpsellRecommendationType.item,
      recommendedItemId: ids.itemMasalaChai,
      message: 'Pair your curry with a hot Masala Chai?',
      discountType: UpsellDiscountType.none,
      discountValue: 0,
      priority: 1,
      isActive: true,
    },
    update: { isActive: true },
  });

  await prisma.customer.upsert({
    where: {
      restaurantId_phone: {
        restaurantId: ids.restaurant,
        phone: '+919988776655',
      },
    },
    create: {
      id: ids.customer,
      restaurantId: ids.restaurant,
      phone: '+919988776655',
      name: 'Dev Customer',
      totalOrders: 1,
      totalSpent: 320,
      firstOrderAt: new Date(),
      lastOrderAt: new Date(),
    },
    update: {},
  });

  await prisma.loyaltyAccount.upsert({
    where: { customerId: ids.customer },
    create: {
      id: ids.loyaltyAccount,
      restaurantId: ids.restaurant,
      customerId: ids.customer,
      pointsBalance: 32,
      lifetimePointsEarned: 32,
    },
    update: {},
  });

  await prisma.order.upsert({
    where: { idempotencyKey: 'seed-order-spice-garden-001' },
    create: {
      id: ids.order,
      restaurantId: ids.restaurant,
      tableId: ids.table1,
      qrCodeId: ids.qr1,
      customerId: ids.customer,
      orderNumber: 'ORD-SEED-SG-001',
      status: OrderStatus.NEW,
      subtotalAmount: 320,
      discountAmount: 0,
      couponDiscountAmount: 0,
      loyaltyRedemptionAmount: 0,
      taxAmount: 0,
      totalAmount: 320,
      loyaltyPointsEarned: 32,
      idempotencyKey: 'seed-order-spice-garden-001',
    },
    update: {},
  });

  await prisma.orderItem.upsert({
    where: { id: ids.orderItem },
    create: {
      id: ids.orderItem,
      restaurantId: ids.restaurant,
      orderId: ids.order,
      menuItemId: ids.itemButterChicken,
      itemName: 'Butter Chicken',
      unitPriceSnapshot: 320,
      variantPriceSnapshot: 0,
      addonTotalSnapshot: 0,
      quantity: 1,
      lineTotal: 320,
    },
    update: {},
  });

  await prisma.payment.upsert({
    where: { idempotencyKey: 'seed-payment-spice-garden-001' },
    create: {
      id: ids.payment,
      restaurantId: ids.restaurant,
      orderId: ids.order,
      status: PaymentStatus.PAY_AT_RESTAURANT,
      method: PaymentMethod.cash,
      amount: 320,
      idempotencyKey: 'seed-payment-spice-garden-001',
    },
    update: {},
  });
}

async function seedCoastalCafe(
  prisma: PrismaClient,
  passwordHash: string,
): Promise<void> {
  const ids = SEED_IDS.coastalCafe;

  await prisma.restaurant.upsert({
    where: { slug: 'coastal-cafe-dev' },
    create: {
      id: ids.restaurant,
      name: 'Coastal Cafe (Dev)',
      slug: 'coastal-cafe-dev',
      ownerName: 'Priya Nair',
      email: 'contact@coastal-cafe-dev.dinely.local',
      phone: '+919876543211',
      city: 'Kochi',
      state: 'Kerala',
      country: 'India',
      description: 'Development fixture — coastal cafe.',
      isActive: true,
    },
    update: {
      name: 'Coastal Cafe (Dev)',
      isActive: true,
      deletedAt: null,
    },
  });

  await upsertOwnerAndStaff(prisma, {
    ownerId: ids.owner,
    staffId: ids.staff,
    ownerEmail: 'owner@coastal-cafe-dev.dinely.local',
    staffEmail: 'staff@coastal-cafe-dev.dinely.local',
    passwordHash,
    restaurantId: ids.restaurant,
  });

  await seedRestaurantSettingsTemplate(prisma, ids.restaurant, ids.settings);
  await seedTrialSubscription(prisma, ids.restaurant, ids.subscription);
  await seedLoyaltyConfig(prisma, ids.restaurant, ids.loyaltyConfig);

  await prisma.restaurantTable.upsert({
    where: { id: ids.table1 },
    create: {
      id: ids.table1,
      restaurantId: ids.restaurant,
      name: 'Table 1',
      capacity: 4,
      sortOrder: 1,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.restaurantTable.upsert({
    where: { id: ids.table2 },
    create: {
      id: ids.table2,
      restaurantId: ids.restaurant,
      name: 'Table 2',
      capacity: 6,
      sortOrder: 2,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.qrCode.upsert({
    where: { token: 'seed-qr-coastal-cafe-table-1' },
    create: {
      id: ids.qr1,
      restaurantId: ids.restaurant,
      tableId: ids.table1,
      token: 'seed-qr-coastal-cafe-table-1',
      isActive: true,
    },
    update: { isActive: true, revokedAt: null },
  });

  await prisma.qrCode.upsert({
    where: { token: 'seed-qr-coastal-cafe-table-2' },
    create: {
      id: ids.qr2,
      restaurantId: ids.restaurant,
      tableId: ids.table2,
      token: 'seed-qr-coastal-cafe-table-2',
      isActive: true,
    },
    update: { isActive: true, revokedAt: null },
  });

  await prisma.menuCategory.upsert({
    where: { id: ids.categoryBreakfast },
    create: {
      id: ids.categoryBreakfast,
      restaurantId: ids.restaurant,
      name: 'Breakfast',
      sortOrder: 1,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.menuCategory.upsert({
    where: { id: ids.categorySeafood },
    create: {
      id: ids.categorySeafood,
      restaurantId: ids.restaurant,
      name: 'Seafood',
      sortOrder: 2,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.menuCategory.upsert({
    where: { id: ids.categoryBeverages },
    create: {
      id: ids.categoryBeverages,
      restaurantId: ids.restaurant,
      name: 'Beverages',
      sortOrder: 3,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.menuItem.upsert({
    where: { id: ids.itemAvocadoToast },
    create: {
      id: ids.itemAvocadoToast,
      restaurantId: ids.restaurant,
      categoryId: ids.categoryBreakfast,
      name: 'Avocado Toast',
      basePrice: 180,
      dietaryType: DietaryType.vegan,
      isAvailable: true,
      sortOrder: 1,
    },
    update: { isAvailable: true, deletedAt: null },
  });

  await prisma.menuItem.upsert({
    where: { id: ids.itemGrilledFish },
    create: {
      id: ids.itemGrilledFish,
      restaurantId: ids.restaurant,
      categoryId: ids.categorySeafood,
      name: 'Grilled Fish',
      basePrice: 380,
      dietaryType: DietaryType.non_veg,
      isAvailable: true,
      isFeatured: true,
      sortOrder: 1,
    },
    update: { isAvailable: true, deletedAt: null },
  });

  await prisma.menuItem.upsert({
    where: { id: ids.itemColdCoffee },
    create: {
      id: ids.itemColdCoffee,
      restaurantId: ids.restaurant,
      categoryId: ids.categoryBeverages,
      name: 'Cold Coffee',
      basePrice: 90,
      dietaryType: DietaryType.veg,
      isAvailable: true,
      sortOrder: 1,
    },
    update: { isAvailable: true, deletedAt: null },
  });

  await prisma.variantGroup.upsert({
    where: { id: ids.variantGroupSize },
    create: {
      id: ids.variantGroupSize,
      restaurantId: ids.restaurant,
      itemId: ids.itemGrilledFish,
      name: 'Size',
      isRequired: true,
      minSelect: 1,
      maxSelect: 1,
      sortOrder: 1,
    },
    update: { isActive: true },
  });

  await prisma.variant.upsert({
    where: { id: ids.variantSingle },
    create: {
      id: ids.variantSingle,
      restaurantId: ids.restaurant,
      groupId: ids.variantGroupSize,
      name: 'Single Fillet',
      priceDelta: 0,
      isDefault: true,
      sortOrder: 1,
    },
    update: { isActive: true },
  });

  await prisma.variant.upsert({
    where: { id: ids.variantDouble },
    create: {
      id: ids.variantDouble,
      restaurantId: ids.restaurant,
      groupId: ids.variantGroupSize,
      name: 'Double Fillet',
      priceDelta: 120,
      isDefault: false,
      sortOrder: 2,
    },
    update: { isActive: true },
  });

  await prisma.addonGroup.upsert({
    where: { id: ids.addonGroupSides },
    create: {
      id: ids.addonGroupSides,
      restaurantId: ids.restaurant,
      itemId: ids.itemGrilledFish,
      name: 'Sides',
      minSelect: 0,
      maxSelect: 2,
      sortOrder: 1,
    },
    update: { isActive: true },
  });

  await prisma.addon.upsert({
    where: { id: ids.addonSideSalad },
    create: {
      id: ids.addonSideSalad,
      restaurantId: ids.restaurant,
      groupId: ids.addonGroupSides,
      name: 'Side Salad',
      price: 50,
      sortOrder: 1,
    },
    update: { isActive: true },
  });

  await prisma.offer.upsert({
    where: { id: ids.offerHappyHour },
    create: {
      id: ids.offerHappyHour,
      restaurantId: ids.restaurant,
      name: 'Happy Hour Flat Off',
      description: 'Flat Rs 50 off orders above Rs 300',
      type: OfferType.flat,
      value: 50,
      minOrderAmount: 300,
      applicableTo: OfferApplicableTo.all,
      isActive: true,
    },
    update: { isActive: true, deletedAt: null },
  });

  await prisma.coupon.upsert({
    where: {
      restaurantId_code: {
        restaurantId: ids.restaurant,
        code: 'COAST50',
      },
    },
    create: {
      id: ids.couponHappyHour,
      restaurantId: ids.restaurant,
      offerId: ids.offerHappyHour,
      code: 'COAST50',
      isActive: true,
    },
    update: { isActive: true },
  });

  await prisma.upsellRule.upsert({
    where: { id: ids.upsellRule },
    create: {
      id: ids.upsellRule,
      restaurantId: ids.restaurant,
      name: 'Suggest cold coffee with seafood',
      triggerType: UpsellTriggerType.item_added,
      triggerItemId: ids.itemGrilledFish,
      recommendationType: UpsellRecommendationType.item,
      recommendedItemId: ids.itemColdCoffee,
      message: 'Add a refreshing Cold Coffee?',
      discountType: UpsellDiscountType.flat,
      discountValue: 20,
      priority: 1,
      isActive: true,
    },
    update: { isActive: true },
  });

  await prisma.customer.upsert({
    where: {
      restaurantId_phone: {
        restaurantId: ids.restaurant,
        phone: '+919977665544',
      },
    },
    create: {
      id: ids.customer,
      restaurantId: ids.restaurant,
      phone: '+919977665544',
      name: 'Dev Customer',
      totalOrders: 1,
      totalSpent: 380,
      firstOrderAt: new Date(),
      lastOrderAt: new Date(),
    },
    update: {},
  });

  await prisma.loyaltyAccount.upsert({
    where: { customerId: ids.customer },
    create: {
      id: ids.loyaltyAccount,
      restaurantId: ids.restaurant,
      customerId: ids.customer,
      pointsBalance: 38,
      lifetimePointsEarned: 38,
    },
    update: {},
  });

  await prisma.order.upsert({
    where: { idempotencyKey: 'seed-order-coastal-cafe-001' },
    create: {
      id: ids.order,
      restaurantId: ids.restaurant,
      tableId: ids.table1,
      qrCodeId: ids.qr1,
      customerId: ids.customer,
      orderNumber: 'ORD-SEED-CC-001',
      status: OrderStatus.NEW,
      subtotalAmount: 380,
      discountAmount: 0,
      couponDiscountAmount: 0,
      loyaltyRedemptionAmount: 0,
      taxAmount: 0,
      totalAmount: 380,
      loyaltyPointsEarned: 38,
      idempotencyKey: 'seed-order-coastal-cafe-001',
    },
    update: {},
  });

  await prisma.orderItem.upsert({
    where: { id: ids.orderItem },
    create: {
      id: ids.orderItem,
      restaurantId: ids.restaurant,
      orderId: ids.order,
      menuItemId: ids.itemGrilledFish,
      itemName: 'Grilled Fish',
      unitPriceSnapshot: 380,
      variantPriceSnapshot: 0,
      addonTotalSnapshot: 0,
      quantity: 1,
      lineTotal: 380,
    },
    update: {},
  });

  await prisma.payment.upsert({
    where: { idempotencyKey: 'seed-payment-coastal-cafe-001' },
    create: {
      id: ids.payment,
      restaurantId: ids.restaurant,
      orderId: ids.order,
      status: PaymentStatus.PAY_AT_RESTAURANT,
      method: PaymentMethod.cash,
      amount: 380,
      idempotencyKey: 'seed-payment-coastal-cafe-001',
    },
    update: {},
  });
}

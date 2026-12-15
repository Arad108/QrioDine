import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import { expect } from 'vitest';
import { PrismaService } from '../../src/database/prisma.service';
import { RazorpayClient, RazorpayPayment } from '../../src/modules/payments/razorpay.client';

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface Reply {
  status: number;
  // The tests read many response shapes; typing each would only repeat the API.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  code?: string;
  message?: string;
}

/** A fresh restaurant made the way the admin panel makes one. */
export interface Venue {
  id: string;
  /** The owner's access token. */
  owner: string;
  ownerEmail: string;
  ownerPassword: string;
  /** Already used once, to unlock the "computer" these tests run on. */
  licenceKey: string;
  /** Table 1's QR token. */
  token: string;
  tableId: string;
  categoryId: string;
}

/** Stands in for Razorpay: tests decide what the gateway says. */
export class FakeRazorpay {
  attempts: RazorpayPayment[] = [];
  refunds: { paymentId: string; amount: number }[] = [];
  createOrder = async () => ({ id: `order_${randomUUID().slice(0, 8)}` });
  orderPayments = async () => this.attempts;
  capture = async (_: unknown, id: string, { amount }: { amount: number }) =>
    ({ id, amount, status: 'captured' }) as RazorpayPayment;
  refund = async (_: unknown, paymentId: string, amount: number) => {
    this.refunds.push({ paymentId, amount });
    return { id: 'rfnd_test' };
  };
}

const SEEDED_ADMIN_ID = '00000000-0000-4000-8000-000000000001';

/** The whole API on the dev database, with helpers for acting as each kind of user. */
export class ManagementApp {
  app!: NestFastifyApplication;
  prisma!: PrismaService;
  admin!: string;
  planId!: string;
  readonly razorpay = new FakeRazorpay();
  private readonly restaurantIds: string[] = [];
  /** Each restaurant's unlocked device, by restaurant id. */
  private readonly devices = new Map<string, string>();
  private clients = 0;

  async start(): Promise<void> {
    process.env.NODE_ENV = 'test';
    process.env.PORT = '3103';
    process.env.DATABASE_URL ??= 'postgresql://dinely:dinely_dev_password@localhost:5433/dinely';
    process.env.REDIS_URL ??= 'redis://:dinely_dev_redis@localhost:6380';
    process.env.JWT_SECRET = 'test-jwt-secret-minimum-length-for-validation';
    process.env.ENCRYPTION_KEY = 'ab'.repeat(32);
    if (!/:5433\/dinely/.test(process.env.DATABASE_URL)) {
      throw new Error('These tests require the dev DB on port 5433');
    }
    // Imported late: these read the environment when they load.
    const { AppModule } = await import('../../src/app.module');
    const { configureApp } = await import('../../src/app.setup');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RazorpayClient)
      .useValue(this.razorpay)
      .compile();
    this.app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), {
      logger: ['error'],
    });
    await configureApp(this.app);
    await this.app.init();
    await this.app.getHttpAdapter().getInstance().ready();
    this.prisma = this.app.get(PrismaService);
    this.admin = await this.app.get(JwtService, { strict: false }).signAsync({
      sub: SEEDED_ADMIN_ID,
      email: 'admin@test.local',
      role: UserRole.SUPER_ADMIN,
      restaurantId: null,
    });

    const plan = await this.call('POST', '/admin/plans', this.admin, {
      name: `Test plan ${randomUUID().slice(0, 8)}`,
      monthlyPrice: '10',
      trialDays: 7,
      maxTables: 4,
      maxStaffAccounts: 1,
      maxMenuItems: 60,
      loyaltyEnabled: true,
      couponsEnabled: true,
      onlinePaymentEnabled: true,
      isActive: true,
    });
    expect(plan.status, plan.message).toBe(201);
    this.planId = plan.data.id;
  }

  async call(
    method: Method,
    url: string,
    auth?: string | null,
    payload?: object | Buffer,
    headers: Record<string, string> = {},
  ): Promise<Reply> {
    this.clients += 1; // a new address each time, so rate limits stay out of the way
    const response = await this.app.inject({
      method,
      url: `/api/v1${url}`,
      headers: {
        'x-forwarded-for': `10.9.${this.clients >> 8}.${this.clients & 255}`,
        ...(auth ? { authorization: `Bearer ${auth}`, cookie: this.deviceCookie(auth) } : {}),
        ...headers,
      },
      ...(payload ? { payload } : {}),
    });
    const isJson = String(response.headers['content-type']).includes('json');
    const body = response.body && isJson ? response.json() : null;
    return {
      status: response.statusCode,
      data: body?.data,
      code: body?.error?.code,
      message: body?.error?.message,
    };
  }

  deviceCookie(accessToken: string): string {
    const payload = Buffer.from(accessToken.split('.')[1] ?? '', 'base64url').toString() || '{}';
    const { restaurantId } = JSON.parse(payload) as { restaurantId?: string };
    return this.devices.get(restaurantId ?? '') ?? '';
  }

  /** Unlocks one more computer. The reply's `cookie` is what that computer would keep. */
  async activate(key: string, cookie = '', device = 'Test PC'): Promise<Reply & { cookie: string }> {
    this.clients += 1;
    const response = await this.app.inject({
      method: 'POST',
      url: '/api/v1/licence/activate',
      headers: { 'x-forwarded-for': `10.8.${this.clients >> 8}.${this.clients & 255}`, cookie },
      payload: { key, device },
    });
    const body = response.json();
    return {
      status: response.statusCode,
      data: body.data,
      code: body.error?.code,
      message: body.error?.message,
      cookie: String(response.headers['set-cookie'] ?? '').split(';')[0] ?? '',
    };
  }

  async venue(name: string): Promise<Venue> {
    const ownerEmail = `owner-${randomUUID()}@test.qriodine.local`;
    const made = await this.call('POST', '/admin/restaurants', this.admin, {
      name,
      planId: this.planId,
      tableCount: 2,
      owner: { email: ownerEmail, firstName: 'Test' },
    });
    expect(made.status, made.message).toBe(201);
    this.restaurantIds.push(made.data.id);
    const ownerPassword = made.data.owner.temporaryPassword;
    const { licenceKey } = made.data;
    const unlocked = await this.activate(licenceKey);
    expect(unlocked.status, unlocked.message).toBe(200);
    this.devices.set(made.data.id, unlocked.cookie);
    const login = await this.call('POST', '/auth/login', null, {
      email: ownerEmail,
      password: ownerPassword,
    });
    const owner = login.data.accessToken;
    const tables = await this.call('GET', '/restaurants/me/tables', owner);
    const category = await this.call('POST', '/restaurants/me/menu/categories', owner, {
      name: 'Mains',
    });
    return {
      id: made.data.id,
      owner,
      ownerEmail,
      ownerPassword,
      licenceKey,
      token: tables.data[0].qr.token,
      tableId: tables.data[0].tableId,
      categoryId: category.data.id,
    };
  }

  async dish(venue: Venue, fields: object = {}) {
    const reply = await this.call('POST', '/restaurants/me/menu/items', venue.owner, {
      categoryId: venue.categoryId,
      name: `Dish ${randomUUID().slice(0, 6)}`,
      price: '100',
      ...fields,
    });
    expect(reply.status, reply.message).toBe(201);
    return reply.data;
  }

  quote(venue: Venue, items: object[], extra: object = {}): Promise<Reply> {
    return this.call('POST', `/public/qr/${venue.token}/quote`, null, { items, ...extra });
  }

  /** Orders as a guest does: asks for the total, then agrees to it. */
  async order(
    venue: Venue,
    items: object[],
    { couponCode, phone, ...rest }: { couponCode?: string; phone?: string; note?: string } = {},
  ): Promise<Reply> {
    const quote = await this.quote(venue, items, { couponCode, phone });
    expect(quote.status, quote.message).toBe(200);
    return this.call('POST', `/public/qr/${venue.token}/orders`, null, {
      items,
      couponCode,
      phone,
      ...rest,
      idempotencyKey: randomUUID(),
      expectedTotal: quote.data.total,
    });
  }

  move(venue: Venue, orderId: string, status: string, reason?: string): Promise<Reply> {
    return this.call('PATCH', `/restaurants/me/orders/${orderId}/status`, venue.owner, {
      status,
      reason,
    });
  }

  payCash(venue: Venue, orderId: string): Promise<Reply> {
    return this.call('POST', `/restaurants/me/orders/${orderId}/payment`, venue.owner, {
      method: 'cash',
    });
  }

  settings(venue: Venue, fields: object): Promise<Reply> {
    return this.call('PATCH', '/restaurants/me/settings', venue.owner, fields);
  }

  /** Removes only what these tests made. */
  async stop(): Promise<void> {
    const { prisma } = this;
    const mine = { restaurantId: { in: this.restaurantIds } };
    const members = await prisma.restaurantStaff.findMany({ where: mine, select: { userId: true } });
    const userId = { in: members.map((member) => member.userId) };
    await prisma.auditLog.deleteMany({ where: { OR: [mine, { userId }, { entityId: this.planId }] } });
    await prisma.feedback.deleteMany({ where: mine });
    await prisma.offerUsage.deleteMany({ where: mine });
    await prisma.loyaltyTransaction.deleteMany({ where: mine });
    await prisma.loyaltyAccount.deleteMany({ where: mine });
    await prisma.payment.deleteMany({ where: mine });
    await prisma.orderItemVariant.deleteMany({ where: { orderItem: mine } });
    await prisma.orderItemAddon.deleteMany({ where: { orderItem: mine } });
    await prisma.orderItem.deleteMany({ where: mine });
    await prisma.order.deleteMany({ where: mine });
    await prisma.customer.deleteMany({ where: mine });
    await prisma.coupon.deleteMany({ where: mine });
    await prisma.offer.deleteMany({ where: mine });
    await prisma.reward.deleteMany({ where: mine });
    await prisma.loyaltyConfig.deleteMany({ where: mine });
    await prisma.variant.deleteMany({ where: mine });
    await prisma.variantGroup.deleteMany({ where: mine });
    await prisma.addon.deleteMany({ where: mine });
    await prisma.addonGroup.deleteMany({ where: mine });
    await prisma.menuItem.deleteMany({ where: mine });
    await prisma.menuCategory.deleteMany({ where: mine });
    await prisma.qrCode.deleteMany({ where: mine });
    await prisma.restaurantTable.deleteMany({ where: mine });
    await prisma.mediaAsset.deleteMany({ where: mine });
    await prisma.accessKey.deleteMany({ where: mine });
    await prisma.licensedDevice.deleteMany({ where: mine });
    await prisma.subscription.deleteMany({ where: mine });
    await prisma.restaurantSettings.deleteMany({ where: mine });
    await prisma.restaurantStaff.deleteMany({ where: mine });
    await prisma.refreshToken.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.restaurant.deleteMany({ where: { id: { in: this.restaurantIds } } });
    await prisma.subscriptionPlan.deleteMany({ where: { id: this.planId } });
    await this.app.close();
  }
}

export const line = (menuItemId: string, quantity = 1, optionIds: string[] = []) => ({
  menuItemId,
  quantity,
  optionIds,
});

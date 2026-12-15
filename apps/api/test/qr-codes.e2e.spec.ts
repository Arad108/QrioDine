import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import fastifyCookie from '@fastify/cookie';
import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { SubscriptionStatus, UserRole } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ErrorCode } from '../src/common/constants/error-codes';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import appConfig from '../src/config/app.config';
import databaseConfig from '../src/config/database.config';
import { validateEnvironment } from '../src/config/env.validation';
import jwtConfig from '../src/config/jwt.config';
import redisConfig from '../src/config/redis.config';
import { DatabaseModule } from '../src/database/database.module';
import { PrismaService } from '../src/database/prisma.service';
import { AuthModule } from '../src/modules/auth/auth.module';
import { QrCodesModule } from '../src/modules/qr-codes/qr-codes.module';
import { hashToken } from '../src/common/utils/hash.util';
import { generateQrToken, isQrTokenShaped } from '../src/modules/qr-codes/qr-token.util';

describe('QR token format', () => {
  it('issues unique, URL-safe, 192-bit tokens', () => {
    const tokens = new Set(Array.from({ length: 1000 }, generateQrToken));
    expect(tokens.size).toBe(1000);
    for (const token of tokens) expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });

  it.each(['', 'short', 'a'.repeat(101), "x' OR '1'='1' --xxxx", '../../etc/passwd/xx'])(
    'rejects malformed token %j',
    (token) => expect(isQrTokenShaped(token)).toBe(false),
  );
});

describe('QR codes (integration — QrioDine dev DB)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let jwt: JwtService;
  let ownerA: string;
  let staffA: string;
  let ownerB: string;

  const restaurantA = randomUUID();
  const restaurantB = randomUUID();
  const ownerAId = '10000000-0000-4000-8000-000000000011'; // seeded: audit_logs.user_id FK
  let tableA: string;
  let clientIp = 1;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.PORT = '3103';
    process.env.DATABASE_URL ??= 'postgresql://dinely:dinely_dev_password@localhost:5433/dinely';
    process.env.REDIS_URL ??= 'redis://:dinely_dev_redis@localhost:6380';
    process.env.JWT_SECRET = 'test-jwt-secret-minimum-length-for-validation';
    process.env.CUSTOMER_APP_URL = 'https://menu.example.test/';
    if (!/:5433\/dinely/.test(process.env.DATABASE_URL)) {
      throw new Error('QR integration tests require the dev DB on port 5433');
    }

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [appConfig, databaseConfig, redisConfig, jwtConfig],
          validate: validateEnvironment,
        }),
        DatabaseModule,
        AuthModule,
        QrCodesModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.register(fastifyCookie);
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalInterceptors(new TransformInterceptor());
    app.setGlobalPrefix('api/v1');
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);

    const plan = await prisma.subscriptionPlan.findFirstOrThrow();
    for (const [id, name] of [
      [restaurantA, 'QR Test A'],
      [restaurantB, 'QR Test B'],
    ]) {
      await prisma.restaurant.create({
        data: {
          id,
          name,
          slug: `qr-test-${randomUUID()}`,
          settings: { create: { primaryColor: '#123456' } },
          subscriptions: { create: { planId: plan.id, status: SubscriptionStatus.TRIAL } },
          licensedDevices: { create: { name: 'Test PC', tokenHash: hashToken(`device-${id}`) } },
          menuCategories: { create: { name: `${name} mains` } },
        },
      });
      const category = await prisma.menuCategory.findFirstOrThrow({ where: { restaurantId: id } });
      await prisma.menuItem.createMany({
        data: [
          { restaurantId: id, categoryId: category.id, name: `${name} dish`, basePrice: 99.5 },
          {
            restaurantId: id,
            categoryId: category.id,
            name: `${name} sold out`,
            basePrice: 10,
            isAvailable: false,
            dietaryType: 'veg',
          },
          { restaurantId: id, categoryId: category.id, name: 'Deleted', basePrice: 1, deletedAt: new Date() },
        ],
      });
    }

    const sign = (role: UserRole, restaurantId: string) =>
      jwt.signAsync({ sub: ownerAId, email: 'qr@test.local', role, restaurantId });
    ownerA = await sign(UserRole.RESTAURANT_OWNER, restaurantA);
    staffA = await sign(UserRole.RESTAURANT_STAFF, restaurantA);
    ownerB = await sign(UserRole.RESTAURANT_OWNER, restaurantB);
  });

  afterAll(async () => {
    const mine = { restaurantId: { in: [restaurantA, restaurantB] } };
    await prisma.auditLog.deleteMany({ where: mine });
    await prisma.qrCode.deleteMany({ where: mine });
    await prisma.restaurantTable.deleteMany({ where: mine });
    await prisma.menuItem.deleteMany({ where: mine });
    await prisma.menuCategory.deleteMany({ where: mine });
    await prisma.subscription.deleteMany({ where: mine });
    await prisma.licensedDevice.deleteMany({ where: mine });
    await prisma.restaurantSettings.deleteMany({ where: mine });
    await prisma.restaurant.deleteMany({ where: { id: { in: [restaurantA, restaurantB] } } });
    await app.close();
  });

  beforeEach(async () => {
    clientIp += 1;
    tableA = (
      await prisma.restaurantTable.create({
        data: { restaurantId: restaurantA, name: `T-${randomUUID().slice(0, 8)}` },
      })
    ).id;
  });

  const call = (method: 'GET' | 'POST', path: string, token?: string) =>
    app.inject({
      method,
      url: `/api/v1${path}`,
      headers: {
        'x-forwarded-for': `10.0.0.${clientIp}`,
        ...(token
          ? {
              authorization: `Bearer ${token}`,
              cookie: `qriodine_device=device-${jwt.decode(token).restaurantId}`,
            }
          : {}),
      },
    });
  const regenerate = async (): Promise<{ token: string; url: string }> => {
    const res = await call('POST', `/restaurants/me/tables/${tableA}/regenerate-qr`, ownerA);
    expect(res.statusCode).toBe(200);
    return res.json().data.qr;
  };
  const expectError = (res: { statusCode: number; json(): { error: { code: string } } }, status: number, code: ErrorCode) => {
    expect(res.statusCode).toBe(status);
    expect(res.json().error.code).toBe(code);
  };

  it('resolves a generated QR to the right restaurant and table without leaking ids', async () => {
    const qr = await regenerate();
    expect(qr.url).toBe(`https://menu.example.test/q/${qr.token}`);

    const res = await call('GET', `/public/qr/${qr.token}`);
    expect(res.statusCode).toBe(200);
    expect(res.json().data.restaurant).toMatchObject({ name: 'QR Test A', primaryColor: '#123456' });
    expect(res.body).not.toContain(restaurantA);
    expect(res.body).not.toContain(tableA);
  });

  it('serves only that restaurant’s menu, with unknown dietary status left null', async () => {
    const { token } = await regenerate();
    const res = await call('GET', `/public/qr/${token}/menu`);
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain('QR Test B');
    expect(res.body).not.toContain('Deleted');
    const [category] = res.json().data.categories;
    expect(category.items).toEqual([
      expect.objectContaining({ name: 'QR Test A dish', price: '99.50', dietaryType: null, isAvailable: true }),
      expect.objectContaining({ name: 'QR Test A sold out', dietaryType: 'veg', isAvailable: false }),
    ]);
  });

  it('ignores a restaurantId supplied by the browser', async () => {
    const { token } = await regenerate();
    const res = await call('GET', `/public/qr/${token}/menu?restaurantId=${restaurantB}`);
    expect(res.json().data.categories[0].name).toBe('QR Test A mains');
  });

  it('rejects unknown and malformed tokens', async () => {
    expectError(await call('GET', `/public/qr/${generateQrToken()}`), 404, ErrorCode.QR_INVALID);
    expectError(await call('GET', '/public/qr/nope'), 404, ErrorCode.QR_INVALID);
  });

  it('regenerating kills the old QR for both identity and menu', async () => {
    const old = await regenerate();
    const fresh = await regenerate();
    expect(fresh.token).not.toBe(old.token);
    expectError(await call('GET', `/public/qr/${old.token}`), 410, ErrorCode.QR_REVOKED);
    expectError(await call('GET', `/public/qr/${old.token}/menu`), 410, ErrorCode.QR_REVOKED);
    expect((await call('GET', `/public/qr/${fresh.token}`)).statusCode).toBe(200);
  });

  it('revoking leaves the table with no QR to resolve or download', async () => {
    const { token } = await regenerate();
    const res = await call('POST', `/restaurants/me/tables/${tableA}/revoke-qr`, ownerA);
    expect(res.json().data.qr).toBeNull();
    expectError(await call('GET', `/public/qr/${token}`), 410, ErrorCode.QR_REVOKED);
    expectError(
      await call('GET', `/restaurants/me/tables/${tableA}/qr-download`, ownerA),
      409,
      ErrorCode.QR_REVOKED,
    );
  });

  it('keeps exactly one active QR under concurrent regeneration', async () => {
    await Promise.all(Array.from({ length: 6 }, regenerate));
    expect(await prisma.qrCode.count({ where: { tableId: tableA, isActive: true } })).toBe(1);
    expect(await prisma.qrCode.count({ where: { tableId: tableA } })).toBe(6);
  });

  it('refuses inactive tables, mis-mapped QRs and blocked subscriptions', async () => {
    const { token } = await regenerate();

    await prisma.restaurantTable.update({ where: { id: tableA }, data: { isActive: false } });
    expectError(await call('GET', `/public/qr/${token}`), 404, ErrorCode.TABLE_INACTIVE);
    await prisma.restaurantTable.update({ where: { id: tableA }, data: { isActive: true } });

    await prisma.qrCode.update({ where: { token }, data: { restaurantId: restaurantB } });
    expectError(await call('GET', `/public/qr/${token}`), 404, ErrorCode.QR_INVALID);
    await prisma.qrCode.update({ where: { token }, data: { restaurantId: restaurantA } });

    const setStatus = (status: SubscriptionStatus) =>
      prisma.subscription.updateMany({ where: { restaurantId: restaurantA }, data: { status } });
    await setStatus(SubscriptionStatus.SUSPENDED);
    expectError(await call('GET', `/public/qr/${token}`), 503, ErrorCode.RESTAURANT_INACTIVE);
    await setStatus(SubscriptionStatus.TRIAL);
    expect((await call('GET', `/public/qr/${token}`)).statusCode).toBe(200);
  });

  it('enforces authentication, role and tenant on management routes', async () => {
    const base = `/restaurants/me/tables/${tableA}`;
    const { token } = await regenerate();

    expect((await call('GET', `${base}/qr`)).statusCode).toBe(401);
    expect((await call('GET', `${base}/qr`, staffA)).statusCode).toBe(200);
    expectError(await call('POST', `${base}/regenerate-qr`, staffA), 403, ErrorCode.FORBIDDEN);
    expectError(await call('POST', `${base}/revoke-qr`, staffA), 403, ErrorCode.FORBIDDEN);

    for (const [method, path] of [
      ['GET', 'qr'],
      ['GET', 'qr-download'],
      ['POST', 'regenerate-qr'],
      ['POST', 'revoke-qr'],
    ] as const) {
      expectError(await call(method, `${base}/${path}`, ownerB), 404, ErrorCode.NOT_FOUND);
    }
    expect((await call('GET', '/restaurants/me/tables', ownerB)).json().data).toEqual([]);
    expect((await call('GET', `/public/qr/${token}`)).statusCode).toBe(200);
  });

  it('downloads PNG and SVG and validates the format', async () => {
    await regenerate();
    const base = `/restaurants/me/tables/${tableA}/qr-download`;
    const png = await call('GET', base, staffA);
    expect(png.headers['content-type']).toBe('image/png');
    expect(png.rawPayload.subarray(1, 4).toString()).toBe('PNG');
    const svg = await call('GET', `${base}?format=svg`, staffA);
    expect(svg.headers['content-type']).toContain('image/svg+xml');
    expect(svg.body).toContain('<svg');
    expect((await call('GET', `${base}?format=exe`, staffA)).statusCode).toBe(400);
  });

  it('records who replaced a QR', async () => {
    await regenerate();
    const log = await prisma.auditLog.findFirst({ where: { entityId: tableA, action: 'qr.regenerated' } });
    expect(log).toMatchObject({ restaurantId: restaurantA, userId: ownerAId });
  });

  it('rate limits one client without affecting another', async () => {
    const { token } = await regenerate();
    const statuses: number[] = [];
    for (let i = 0; i < 61; i += 1) statuses.push((await call('GET', `/public/qr/${token}`)).statusCode);
    expect(statuses.slice(0, 60).every((s) => s === 200)).toBe(true);
    expect(statuses[60]).toBe(429);
    clientIp += 1;
    expect((await call('GET', `/public/qr/${token}`)).statusCode).toBe(200);
  });
});

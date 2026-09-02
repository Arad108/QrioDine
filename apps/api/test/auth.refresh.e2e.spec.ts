import 'reflect-metadata';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import fastifyCookie from '@fastify/cookie';
import { UserRole } from '@prisma/client';
import appConfig from '../src/config/app.config';
import databaseConfig from '../src/config/database.config';
import redisConfig from '../src/config/redis.config';
import jwtConfig from '../src/config/jwt.config';
import { validateEnvironment } from '../src/config/env.validation';
import { DatabaseModule } from '../src/database/database.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import { AuthModule } from '../src/modules/auth/auth.module';
import { ErrorCode } from '../src/common/constants/error-codes';
import { PrismaService } from '../src/database/prisma.service';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
} from '../src/common/utils/hash.util';
import {
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
} from '../src/modules/auth/auth.types';

function assertDinelyDatabase(): void {
  const url = process.env.DATABASE_URL ?? '';
  if (!url.includes('/dinely') || !url.includes(':5433')) {
    throw new Error('Auth integration tests require DineLy DB on port 5433');
  }
}

function extractCookieValue(
  setCookie: string | string[] | undefined,
  name: string,
): string | undefined {
  if (!setCookie) return undefined;
  const header = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return header.split(`${name}=`)[1]?.split(';')[0];
}

describe('POST /api/v1/auth/refresh (AUTH-003 integration)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;

  const devPassword = process.env.SEED_DEV_OWNER_PASSWORD ?? 'DevOnly_ChangeMe_2026!';
  const ownerEmail = 'owner@spice-garden-dev.dinely.local';
  const spiceGardenId = '10000000-0000-4000-8000-000000000001';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.PORT = '3103';
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ??
      'postgresql://dinely:dinely_dev_password@localhost:5433/dinely';
    process.env.REDIS_URL =
      process.env.REDIS_URL ?? 'redis://:dinely_dev_redis@localhost:6380';
    process.env.JWT_SECRET = 'test-jwt-secret-minimum-length-for-validation';
    process.env.JWT_EXPIRY = '15m';
    process.env.REFRESH_TOKEN_EXPIRY = '7d';

    assertDinelyDatabase();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [appConfig, databaseConfig, redisConfig, jwtConfig],
          validate: validateEnvironment,
        }),
        DatabaseModule,
        AuthModule,
      ],
    }).compile();

    app = moduleFixture.createNestApplication(new FastifyAdapter());
    await app.register(fastifyCookie);

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalInterceptors(new TransformInterceptor());
    app.setGlobalPrefix('api/v1', { exclude: ['health'] });

    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    prisma = app.get(PrismaService);
    jwtService = app.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function login(ip = '192.168.120.50') {
    return app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: ownerEmail, password: devPassword },
      headers: { 'x-forwarded-for': ip },
    });
  }

  async function refresh(cookie: string, ip = '192.168.120.50') {
    return app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      headers: {
        cookie,
        'x-forwarded-for': ip,
      },
    });
  }

  it('valid refresh returns new access token and rotated refresh cookie', async () => {
    const loginResponse = await login(`192.168.120.${Date.now() % 200}`);
    expect(loginResponse.statusCode).toBe(201);

    const loginCookie = loginResponse.headers['set-cookie'];
    const rawToken = extractCookieValue(loginCookie, REFRESH_COOKIE_NAME);
    expect(rawToken).toBeTruthy();

    const refreshResponse = await refresh(`${REFRESH_COOKIE_NAME}=${rawToken}`);
    expect(refreshResponse.statusCode).toBe(201);

    const body = JSON.parse(refreshResponse.body);
    expect(body.success).toBe(true);
    expect(body.data.accessToken).toBeTruthy();
    expect(JSON.stringify(body.data)).not.toContain(rawToken);

    const payload = jwtService.verify<{
      sub: string;
      role: string;
      restaurantId: string;
    }>(body.data.accessToken);
    expect(payload.role).toBe(UserRole.RESTAURANT_OWNER);
    expect(payload.restaurantId).toBe(spiceGardenId);

    const newRawToken = extractCookieValue(
      refreshResponse.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    );
    expect(newRawToken).toBeTruthy();
    expect(newRawToken).not.toBe(rawToken);

    const cookieHeader = Array.isArray(refreshResponse.headers['set-cookie'])
      ? refreshResponse.headers['set-cookie'][0]
      : refreshResponse.headers['set-cookie'];
    expect(cookieHeader).toContain('HttpOnly');
    expect(cookieHeader).toContain('SameSite=Strict');
    expect(cookieHeader).toContain(`Path=${REFRESH_COOKIE_PATH}`);
  });

  it('stores only hashed refresh token in database', async () => {
    const loginResponse = await login(`192.168.121.${Date.now() % 200}`);
    const rawToken = extractCookieValue(
      loginResponse.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;

    const stored = await prisma.refreshToken.findMany({
      where: { tokenHash: hashToken(rawToken) },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0]?.tokenHash).toBe(hashToken(rawToken));
    expect(stored[0]?.tokenHash).not.toBe(rawToken);
  });

  it('old refresh token becomes unusable after rotation', async () => {
    const loginResponse = await login(`192.168.122.${Date.now() % 200}`);
    const oldRawToken = extractCookieValue(
      loginResponse.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;

    const firstRefresh = await refresh(`${REFRESH_COOKIE_NAME}=${oldRawToken}`);
    expect(firstRefresh.statusCode).toBe(201);

    const reuseResponse = await refresh(`${REFRESH_COOKIE_NAME}=${oldRawToken}`);
    expect(reuseResponse.statusCode).toBe(401);
    const body = JSON.parse(reuseResponse.body);
    expect(body.error.code).toBe(ErrorCode.TOKEN_INVALID);
    expect(body.error.message).toBe('Invalid refresh token');
  });

  it('revoked refresh token reuse revokes all active tokens and creates audit event', async () => {
    const loginResponse = await login(`192.168.123.${Date.now() % 200}`);
    const oldRawToken = extractCookieValue(
      loginResponse.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;

    const firstRefresh = await refresh(`${REFRESH_COOKIE_NAME}=${oldRawToken}`);
    expect(firstRefresh.statusCode).toBe(201);

    const newRawToken = extractCookieValue(
      firstRefresh.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;

    const owner = await prisma.user.findFirst({
      where: { email: ownerEmail, deletedAt: null },
    });
    expect(owner).toBeTruthy();

    const beforeReuseAudit = await prisma.auditLog.count({
      where: { action: 'auth.refresh.token_reuse', userId: owner!.id },
    });

    const reuseResponse = await refresh(`${REFRESH_COOKIE_NAME}=${oldRawToken}`);
    expect(reuseResponse.statusCode).toBe(401);

    const afterReuseAudit = await prisma.auditLog.count({
      where: { action: 'auth.refresh.token_reuse', userId: owner!.id },
    });
    expect(afterReuseAudit).toBeGreaterThan(beforeReuseAudit);

    const activeCount = await prisma.refreshToken.count({
      where: {
        userId: owner!.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    expect(activeCount).toBe(0);

    const validNewRefresh = await refresh(`${REFRESH_COOKIE_NAME}=${newRawToken}`);
    expect(validNewRefresh.statusCode).toBe(401);
  });

  it('missing refresh cookie returns 401', async () => {
    const response = await refresh('');
    expect(response.statusCode).toBe(401);
    const body = JSON.parse(response.body);
    expect(body.error.code).toBe(ErrorCode.TOKEN_INVALID);
  });

  it('unknown refresh token returns 401', async () => {
    const response = await refresh(
      `${REFRESH_COOKIE_NAME}=${generateOpaqueToken()}`,
    );
    expect(response.statusCode).toBe(401);
    const body = JSON.parse(response.body);
    expect(body.error.code).toBe(ErrorCode.TOKEN_INVALID);
  });

  it('expired refresh token returns 401', async () => {
    const email = `auth003-refresh-expired-${Date.now()}@test.dinely.local`;
    const passwordHash = await hashPassword('RefreshExpired1');
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: UserRole.RESTAURANT_STAFF,
        isActive: true,
      },
    });

    const rawToken = generateOpaqueToken();
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    try {
      const response = await refresh(`${REFRESH_COOKIE_NAME}=${rawToken}`);
      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe(ErrorCode.TOKEN_INVALID);
    } finally {
      await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('creates audit log on successful refresh rotation', async () => {
    const loginResponse = await login(`192.168.124.${Date.now() % 200}`);
    const rawToken = extractCookieValue(
      loginResponse.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;

    const owner = await prisma.user.findFirst({
      where: { email: ownerEmail, deletedAt: null },
    });

    const before = await prisma.auditLog.count({
      where: { action: 'auth.refresh.rotation', userId: owner!.id },
    });

    const refreshResponse = await refresh(`${REFRESH_COOKIE_NAME}=${rawToken}`);
    expect(refreshResponse.statusCode).toBe(201);

    const after = await prisma.auditLog.count({
      where: { action: 'auth.refresh.rotation', userId: owner!.id },
    });
    expect(after).toBeGreaterThan(before);
  });

  it('response never exposes raw refresh token', async () => {
    const loginResponse = await login(`192.168.125.${Date.now() % 200}`);
    const rawToken = extractCookieValue(
      loginResponse.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;

    const refreshResponse = await refresh(`${REFRESH_COOKIE_NAME}=${rawToken}`);
    expect(refreshResponse.body).not.toContain(rawToken);

    const newRawToken = extractCookieValue(
      refreshResponse.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    );
    expect(refreshResponse.body).not.toContain(newRawToken ?? '');
  });
});

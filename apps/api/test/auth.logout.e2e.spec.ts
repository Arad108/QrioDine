import 'reflect-metadata';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

describe('POST /api/v1/auth/logout (AUTH-004 integration)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;

  const devPassword = process.env.SEED_DEV_OWNER_PASSWORD ?? 'DevOnly_ChangeMe_2026!';
  const ownerEmail = 'owner@spice-garden-dev.dinely.local';
  const superAdminEmail = process.env.SEED_SUPER_ADMIN_EMAIL ?? 'admin@qriodine.dev';
  const superAdminPassword =
    process.env.SEED_SUPER_ADMIN_PASSWORD ?? 'DevOnly_ChangeMe_2026!';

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
  });

  afterAll(async () => {
    await app.close();
  });

  async function login(
    email: string,
    password: string,
    ip = '192.168.130.50',
  ) {
    return app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email, password },
      headers: { 'x-forwarded-for': ip },
    });
  }

  async function logout(cookie?: string, ip = '192.168.130.50') {
    return app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: {
        ...(cookie ? { cookie } : {}),
        'x-forwarded-for': ip,
      },
    });
  }

  async function refresh(cookie: string) {
    return app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      headers: { cookie },
    });
  }

  it('successful logout revokes refresh token and clears cookie', async () => {
    const loginResponse = await login(
      ownerEmail,
      devPassword,
      `192.168.130.${Date.now() % 200}`,
    );
    expect(loginResponse.statusCode).toBe(201);

    const rawToken = extractCookieValue(
      loginResponse.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;
    expect(rawToken).toBeTruthy();

    const storedBefore = await prisma.refreshToken.findFirst({
      where: { tokenHash: hashToken(rawToken) },
    });
    expect(storedBefore?.revokedAt).toBeNull();

    const logoutResponse = await logout(`${REFRESH_COOKIE_NAME}=${rawToken}`);
    expect(logoutResponse.statusCode).toBe(201);

    const body = JSON.parse(logoutResponse.body);
    expect(body.success).toBe(true);
    expect(body.data.message).toBe('Logged out successfully');
    expect(logoutResponse.body).not.toContain(rawToken);

    const storedAfter = await prisma.refreshToken.findFirst({
      where: { tokenHash: hashToken(rawToken) },
    });
    expect(storedAfter?.revokedAt).not.toBeNull();

    const clearCookie = logoutResponse.headers['set-cookie'];
    const cookieHeader = Array.isArray(clearCookie)
      ? clearCookie.join('; ')
      : clearCookie ?? '';
    expect(cookieHeader).toContain(`${REFRESH_COOKIE_NAME}=`);
    expect(cookieHeader).toContain(`Path=${REFRESH_COOKIE_PATH}`);
    expect(cookieHeader).toContain('HttpOnly');
    expect(cookieHeader).toContain('SameSite=Strict');
    expect(
      cookieHeader.includes('Max-Age=0') ||
        cookieHeader.includes('Expires=Thu, 01 Jan 1970'),
    ).toBe(true);

    const refreshResponse = await refresh(`${REFRESH_COOKIE_NAME}=${rawToken}`);
    expect(refreshResponse.statusCode).toBe(401);
    const refreshBody = JSON.parse(refreshResponse.body);
    expect(refreshBody.error.code).toBe(ErrorCode.TOKEN_INVALID);
  });

  it('creates auth.logout audit event on successful logout', async () => {
    const loginResponse = await login(
      ownerEmail,
      devPassword,
      `192.168.131.${Date.now() % 200}`,
    );
    const rawToken = extractCookieValue(
      loginResponse.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;

    const owner = await prisma.user.findFirst({
      where: { email: ownerEmail, deletedAt: null },
    });

    const before = await prisma.auditLog.count({
      where: { action: 'auth.logout', userId: owner!.id },
    });

    await logout(`${REFRESH_COOKIE_NAME}=${rawToken}`);

    const after = await prisma.auditLog.count({
      where: { action: 'auth.logout', userId: owner!.id },
    });
    expect(after).toBeGreaterThan(before);
  });

  it('missing refresh cookie returns success without error', async () => {
    const response = await logout();
    expect(response.statusCode).toBe(201);
    const body = JSON.parse(response.body);
    expect(body.data.message).toBe('Logged out successfully');

    const clearCookie = response.headers['set-cookie'];
    expect(clearCookie).toBeTruthy();
  });

  it('already revoked refresh token logout is idempotent', async () => {
    const loginResponse = await login(
      ownerEmail,
      devPassword,
      `192.168.132.${Date.now() % 200}`,
    );
    const rawToken = extractCookieValue(
      loginResponse.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;

    const first = await logout(`${REFRESH_COOKIE_NAME}=${rawToken}`);
    expect(first.statusCode).toBe(201);

    const second = await logout(`${REFRESH_COOKIE_NAME}=${rawToken}`);
    expect(second.statusCode).toBe(201);
    const body = JSON.parse(second.body);
    expect(body.data.message).toBe('Logged out successfully');
  });

  it('expired refresh token logout is idempotent', async () => {
    const email = `auth004-expired-${Date.now()}@test.dinely.local`;
    const passwordHash = await hashPassword('LogoutExpired1');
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
      const response = await logout(`${REFRESH_COOKIE_NAME}=${rawToken}`);
      expect(response.statusCode).toBe(201);
      expect(JSON.parse(response.body).data.message).toBe(
        'Logged out successfully',
      );
    } finally {
      await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('unknown refresh token logout is idempotent', async () => {
    const response = await logout(
      `${REFRESH_COOKIE_NAME}=${generateOpaqueToken()}`,
    );
    expect(response.statusCode).toBe(201);
    expect(JSON.parse(response.body).data.message).toBe(
      'Logged out successfully',
    );
  });

  it('logout revokes only the current session, not other active sessions', async () => {
    const ipA = `192.168.133.${Date.now() % 200}`;
    const ipB = `192.168.134.${(Date.now() + 1) % 200}`;

    const loginA = await login(ownerEmail, devPassword, ipA);
    const loginB = await login(ownerEmail, devPassword, ipB);

    const tokenA = extractCookieValue(
      loginA.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;
    const tokenB = extractCookieValue(
      loginB.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;

    const logoutResponse = await logout(`${REFRESH_COOKIE_NAME}=${tokenA}`);
    expect(logoutResponse.statusCode).toBe(201);

    const storedA = await prisma.refreshToken.findFirst({
      where: { tokenHash: hashToken(tokenA) },
    });
    const storedB = await prisma.refreshToken.findFirst({
      where: { tokenHash: hashToken(tokenB) },
    });

    expect(storedA?.revokedAt).not.toBeNull();
    expect(storedB?.revokedAt).toBeNull();

    const refreshB = await refresh(`${REFRESH_COOKIE_NAME}=${tokenB}`);
    expect(refreshB.statusCode).toBe(201);
  });

  it('logout cannot revoke another user refresh token via cookie alone', async () => {
    const ownerLogin = await login(
      ownerEmail,
      devPassword,
      `192.168.135.${Date.now() % 200}`,
    );
    const adminLogin = await login(
      superAdminEmail,
      superAdminPassword,
      `192.168.136.${(Date.now() + 1) % 200}`,
    );

    const ownerToken = extractCookieValue(
      ownerLogin.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;
    const adminToken = extractCookieValue(
      adminLogin.headers['set-cookie'],
      REFRESH_COOKIE_NAME,
    )!;

    await logout(`${REFRESH_COOKIE_NAME}=${ownerToken}`);

    const ownerStored = await prisma.refreshToken.findFirst({
      where: { tokenHash: hashToken(ownerToken) },
    });
    const adminStored = await prisma.refreshToken.findFirst({
      where: { tokenHash: hashToken(adminToken) },
    });

    expect(ownerStored?.revokedAt).not.toBeNull();
    expect(adminStored?.revokedAt).toBeNull();

    const adminRefresh = await refresh(`${REFRESH_COOKIE_NAME}=${adminToken}`);
    expect(adminRefresh.statusCode).toBe(201);
  });
});

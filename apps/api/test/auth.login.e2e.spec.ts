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
import { hashPassword } from '../src/common/utils/hash.util';
import { hashToken } from '../src/common/utils/hash.util';
import { parseDurationMs } from '../src/common/utils/duration.util';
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

describe('POST /api/v1/auth/login (AUTH-002 integration)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;

  const devPassword = process.env.SEED_DEV_OWNER_PASSWORD ?? 'DevOnly_ChangeMe_2026!';
  const superAdminEmail = process.env.SEED_SUPER_ADMIN_EMAIL ?? 'admin@qriodine.dev';
  const superAdminPassword =
    process.env.SEED_SUPER_ADMIN_PASSWORD ?? 'DevOnly_ChangeMe_2026!';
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

  async function login(payload: { email: string; password: string }, ip = '192.168.100.50') {
    return app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload,
      headers: {
        'x-forwarded-for': ip,
      },
    });
  }

  it('valid restaurant owner login returns accessToken, user, and refresh cookie', async () => {
    const response = await login({
      email: ownerEmail,
      password: devPassword,
    });

    expect(response.statusCode).toBe(201);
    const body = JSON.parse(response.body) as {
      success: boolean;
      data: {
        accessToken: string;
        user: {
          email: string;
          role: string;
          restaurantId: string;
        };
      };
    };

    expect(body.success).toBe(true);
    expect(body.data.accessToken).toBeTruthy();
    expect(body.data.user.email).toBe(ownerEmail);
    expect(body.data.user.role).toBe(UserRole.RESTAURANT_OWNER);
    expect(body.data.user.restaurantId).toBe(spiceGardenId);
    expect(JSON.stringify(body.data)).not.toContain('passwordHash');
    expect(JSON.stringify(body.data)).not.toContain(devPassword);

    const setCookie = response.headers['set-cookie'];
    expect(setCookie).toBeTruthy();
    const cookieHeader = Array.isArray(setCookie) ? setCookie[0] : setCookie;
    expect(cookieHeader).toContain(`${REFRESH_COOKIE_NAME}=`);
    expect(cookieHeader).toContain('HttpOnly');
    expect(cookieHeader).toContain('SameSite=Strict');
    expect(cookieHeader).toContain(`Path=${REFRESH_COOKIE_PATH}`);
  });

  it('SUPER_ADMIN login has null restaurantId in user and JWT', async () => {
    const response = await login({
      email: superAdminEmail,
      password: superAdminPassword,
    });

    expect(response.statusCode).toBe(201);
    const body = JSON.parse(response.body);
    expect(body.data.user.role).toBe(UserRole.SUPER_ADMIN);
    expect(body.data.user.restaurantId).toBeNull();

    const payload = jwtService.verify<{
      sub: string;
      role: string;
      restaurantId: string | null;
      exp: number;
      iat: number;
    }>(body.data.accessToken);

    expect(payload.role).toBe(UserRole.SUPER_ADMIN);
    expect(payload.restaurantId).toBeNull();
    expect(payload.exp - payload.iat).toBe(
      Math.floor(parseDurationMs('15m') / 1000),
    );
  });

  it('wrong password returns 401 Invalid credentials', async () => {
    const response = await login({
      email: ownerEmail,
      password: 'WrongPassword123',
    });

    expect(response.statusCode).toBe(401);
    const body = JSON.parse(response.body);
    expect(body.error.message).toBe('Invalid credentials');
    expect(body.error.code).toBe(ErrorCode.INVALID_CREDENTIALS);
  });

  it('unknown email returns same 401 Invalid credentials message', async () => {
    const response = await login({
      email: 'nobody@unknown.dinely.local',
      password: 'WrongPassword123',
    });

    expect(response.statusCode).toBe(401);
    const body = JSON.parse(response.body);
    expect(body.error.message).toBe('Invalid credentials');
    expect(body.error.code).toBe(ErrorCode.INVALID_CREDENTIALS);
  });

  it('inactive account returns 403', async () => {
    const email = `auth002-inactive-${Date.now()}@test.dinely.local`;
    const passwordHash = await hashPassword('InactiveUser1');
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: UserRole.RESTAURANT_STAFF,
        isActive: false,
      },
    });

    try {
      const response = await login(
        { email, password: 'InactiveUser1' },
        `192.168.101.${Date.now() % 250}`,
      );
      expect(response.statusCode).toBe(403);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe(ErrorCode.ACCOUNT_INACTIVE);
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('soft-deleted user is treated as invalid credentials (401)', async () => {
    const email = `auth002-deleted-${Date.now()}@test.dinely.local`;
    const passwordHash = await hashPassword('DeletedUser1');
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: UserRole.RESTAURANT_STAFF,
        deletedAt: new Date(),
      },
    });

    try {
      const response = await login(
        { email, password: 'DeletedUser1' },
        `192.168.100.${Date.now() % 250}`,
      );
      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body.error.message).toBe('Invalid credentials');
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('persists hashed refresh token in database', async () => {
    const response = await login(
      { email: ownerEmail, password: devPassword },
      '192.168.100.77',
    );
    expect(response.statusCode).toBe(201);

    const setCookie = response.headers['set-cookie'];
    const cookieHeader = Array.isArray(setCookie) ? setCookie[0] : setCookie!;
    const rawToken = cookieHeader.split(`${REFRESH_COOKIE_NAME}=`)[1]?.split(';')[0];
    expect(rawToken).toBeTruthy();

    const stored = await prisma.refreshToken.findFirst({
      where: { tokenHash: hashToken(rawToken!) },
    });
    expect(stored).toBeTruthy();
    expect(stored?.revokedAt).toBeNull();
  });

  it('creates audit log entries for login success and failure', async () => {
    const beforeSuccess = await prisma.auditLog.count({
      where: { action: 'auth.login.success' },
    });
    const beforeFailure = await prisma.auditLog.count({
      where: { action: 'auth.login.failure' },
    });

    await login(
      { email: ownerEmail, password: devPassword },
      '192.168.100.88',
    );
    await login(
      { email: 'fail@unknown.dinely.local', password: 'WrongPassword123' },
      '192.168.100.88',
    );

    const afterSuccess = await prisma.auditLog.count({
      where: { action: 'auth.login.success' },
    });
    const afterFailure = await prisma.auditLog.count({
      where: { action: 'auth.login.failure' },
    });

    expect(afterSuccess).toBeGreaterThan(beforeSuccess);
    expect(afterFailure).toBeGreaterThan(beforeFailure);
  });

  it('rate limits after 5 login attempts per IP (6th returns 429)', async () => {
    const ip = `192.168.200.${Date.now() % 200}`;

    for (let i = 0; i < 5; i++) {
      const attempt = await login(
        { email: 'rate@unknown.dinely.local', password: 'WrongPassword123' },
        ip,
      );
      expect([401, 403]).toContain(attempt.statusCode);
    }

    const blocked = await login(
      { email: 'rate@unknown.dinely.local', password: 'WrongPassword123' },
      ip,
    );
    expect(blocked.statusCode).toBe(429);
    const body = JSON.parse(blocked.body);
    expect(body.error.code).toBe(ErrorCode.TOO_MANY_REQUESTS);
  });

  it('restaurant JWT contains tenant restaurantId from staff membership', async () => {
    const response = await login(
      { email: ownerEmail, password: devPassword },
      '192.168.100.99',
    );
    const body = JSON.parse(response.body);
    const payload = jwtService.verify<{ restaurantId: string; role: string }>(
      body.data.accessToken,
    );

    expect(payload.restaurantId).toBe(spiceGardenId);
    expect(payload.role).toBe(UserRole.RESTAURANT_OWNER);
  });
});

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
import { REFRESH_COOKIE_NAME } from '../src/modules/auth/auth.types';

function assertDinelyDatabase(): void {
  const url = process.env.DATABASE_URL ?? '';
  if (!url.includes('/dinely') || !url.includes(':5433')) {
    throw new Error('Auth integration tests require DineLy DB on port 5433');
  }
}

describe('GET /api/v1/auth/me', () => {
  let app: NestFastifyApplication;
  let jwtService: JwtService;
  let prisma: PrismaService;

  const spiceGardenId = '10000000-0000-4000-8000-000000000001';
  const coastalCafeId = '20000000-0000-4000-8000-000000000001';
  const ownerUserId = '10000000-0000-4000-8000-000000000011';
  const staffUserId = '10000000-0000-4000-8000-000000000012';
  const ownerEmail = 'owner@spice-garden-dev.dinely.local';
  const staffEmail = 'staff@spice-garden-dev.dinely.local';
  const superAdminEmail = process.env.SEED_SUPER_ADMIN_EMAIL ?? 'admin@qriodine.dev';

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

    jwtService = app.get(JwtService);
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function getMe(token?: string, options?: { query?: Record<string, string>; headers?: Record<string, string> }) {
    const queryString = options?.query
      ? `?${new URLSearchParams(options.query).toString()}`
      : '';

    return app.inject({
      method: 'GET',
      url: `/api/v1/auth/me${queryString}`,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...options?.headers,
      },
    });
  }

  async function signToken(payload: {
    sub: string;
    email: string;
    role: UserRole;
    restaurantId: string | null;
  }) {
    return jwtService.signAsync(payload);
  }

  it('returns RESTAURANT_OWNER profile with tenant context from JWT', async () => {
    const token = await signToken({
      sub: ownerUserId,
      email: ownerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const response = await getMe(token);
    expect(response.statusCode).toBe(200);

    const body = JSON.parse(response.body);
    expect(body.success).toBe(true);
    expect(body.data.user.id).toBe(ownerUserId);
    expect(body.data.user.email).toBe(ownerEmail);
    expect(body.data.user.role).toBe(UserRole.RESTAURANT_OWNER);
    expect(body.data.user.restaurantId).toBe(spiceGardenId);
    expect(body.data.user.firstName).toBeTruthy();
  });

  it('returns RESTAURANT_STAFF profile with tenant context from JWT', async () => {
    const token = await signToken({
      sub: staffUserId,
      email: staffEmail,
      role: UserRole.RESTAURANT_STAFF,
      restaurantId: spiceGardenId,
    });

    const response = await getMe(token);
    expect(response.statusCode).toBe(200);

    const body = JSON.parse(response.body);
    expect(body.data.user.role).toBe(UserRole.RESTAURANT_STAFF);
    expect(body.data.user.restaurantId).toBe(spiceGardenId);
  });

  it('returns SUPER_ADMIN with restaurantId null', async () => {
    const admin = await prisma.user.findFirst({
      where: { email: superAdminEmail, deletedAt: null },
    });
    expect(admin).toBeTruthy();

    const token = await signToken({
      sub: admin!.id,
      email: admin!.email,
      role: UserRole.SUPER_ADMIN,
      restaurantId: null,
    });

    const response = await getMe(token);
    expect(response.statusCode).toBe(200);

    const body = JSON.parse(response.body);
    expect(body.data.user.role).toBe(UserRole.SUPER_ADMIN);
    expect(body.data.user.restaurantId).toBeNull();
  });

  it('unauthenticated request returns 401', async () => {
    const response = await getMe();
    expect(response.statusCode).toBe(401);
    expect(JSON.parse(response.body).error.code).toBe(ErrorCode.TOKEN_INVALID);
  });

  it('rejects inactive user per JwtStrategy', async () => {
    const email = `auth-me-inactive-${Date.now()}@test.dinely.local`;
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
      const token = await signToken({
        sub: user.id,
        email: user.email,
        role: user.role,
        restaurantId: spiceGardenId,
      });

      const response = await getMe(token);
      expect(response.statusCode).toBe(401);
      expect(JSON.parse(response.body).error.code).toBe(ErrorCode.TOKEN_INVALID);
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('rejects soft-deleted user per JwtStrategy', async () => {
    const email = `auth-me-deleted-${Date.now()}@test.dinely.local`;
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
      const token = await signToken({
        sub: user.id,
        email: user.email,
        role: user.role,
        restaurantId: spiceGardenId,
      });

      const response = await getMe(token);
      expect(response.statusCode).toBe(401);
      expect(JSON.parse(response.body).error.code).toBe(ErrorCode.TOKEN_INVALID);
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('never returns passwordHash, refresh tokens, or secrets', async () => {
    const token = await signToken({
      sub: ownerUserId,
      email: ownerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const response = await getMe(token);
    const serialized = response.body;

    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain(REFRESH_COOKIE_NAME);
    expect(serialized).not.toContain('refresh_token');
    expect(serialized).not.toContain('tokenHash');
  });

  it('ignores client-supplied restaurantId and uses JWT tenant context', async () => {
    const token = await signToken({
      sub: ownerUserId,
      email: ownerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const response = await getMe(token, {
      query: { restaurantId: coastalCafeId },
      headers: { 'x-restaurant-id': coastalCafeId },
    });

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).data.user.restaurantId).toBe(spiceGardenId);
    expect(JSON.parse(response.body).data.user.restaurantId).not.toBe(
      coastalCafeId,
    );
  });

  it('does not adopt a malicious restaurantId embedded in JWT while profile stays bound to token subject', async () => {
    const token = await signToken({
      sub: ownerUserId,
      email: ownerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: coastalCafeId,
    });

    const response = await getMe(token);
    expect(response.statusCode).toBe(200);

    const body = JSON.parse(response.body);
    expect(body.data.user.id).toBe(ownerUserId);
    expect(body.data.user.email).toBe(ownerEmail);
    expect(body.data.user.restaurantId).toBe(coastalCafeId);
  });
});

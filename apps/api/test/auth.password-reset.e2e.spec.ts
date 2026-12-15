import 'reflect-metadata';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import fastifyCookie from '@fastify/cookie';
import { UserRole, RestaurantStaffRole } from '@prisma/client';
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
  comparePassword,
  hashPassword,
  hashToken,
  isBcryptCost12,
} from '../src/common/utils/hash.util';
import { parseDurationMs } from '../src/common/utils/duration.util';
import {
  FORGOT_PASSWORD_GENERIC_MESSAGE,
  PASSWORD_RESET_EXPIRY,
  REFRESH_COOKIE_NAME,
} from '../src/modules/auth/auth.types';
import { DevEmailAdapter } from '../src/modules/notifications/adapters/dev-email.adapter';

function assertDinelyDatabase(): void {
  const url = process.env.DATABASE_URL ?? '';
  if (!url.includes('/dinely') || !url.includes(':5433')) {
    throw new Error('Auth integration tests require DineLy DB on port 5433');
  }
}

function extractTokenFromLink(content: string): string | undefined {
  const match = content.match(/token=([a-f0-9]{64})/);
  return match?.[1];
}

function extractCookieValue(
  setCookie: string | string[] | undefined,
  name: string,
): string | undefined {
  if (!setCookie) return undefined;
  const header = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return header.split(`${name}=`)[1]?.split(';')[0];
}

describe('Password reset flow (AUTH-006 integration)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let devEmailAdapter: DevEmailAdapter;

  const ownerEmail = 'owner@spice-garden-dev.dinely.local';
  const ownerUserId = '10000000-0000-4000-8000-000000000011';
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
    process.env.RESTAURANT_APP_URL = 'http://localhost:3101';
    process.env.ADMIN_APP_URL = 'http://localhost:3102';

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
    devEmailAdapter = app.get(DevEmailAdapter);
  });

  beforeEach(() => {
    devEmailAdapter.clearSentMessages();
  });

  afterAll(async () => {
    await app.close();
  });

  async function forgotPassword(email: string, ip = '192.168.140.50') {
    return app.inject({
      method: 'POST',
      url: '/api/v1/auth/forgot-password',
      payload: { email },
      headers: { 'x-forwarded-for': ip },
    });
  }

  async function resetPassword(
    token: string,
    newPassword: string,
    ip = '192.168.140.50',
  ) {
    return app.inject({
      method: 'POST',
      url: '/api/v1/auth/reset-password',
      payload: { token, newPassword },
      headers: { 'x-forwarded-for': ip },
    });
  }

  async function login(email: string, password: string, ip: string) {
    return app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email, password },
      headers: { 'x-forwarded-for': ip },
    });
  }

  it('forgot-password returns generic 200 for existing email and stores hashed token', async () => {
    const ip = `192.168.140.${Date.now() % 200}`;
    const response = await forgotPassword(ownerEmail, ip);

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.success).toBe(true);
    expect(body.data.message).toBe(FORGOT_PASSWORD_GENERIC_MESSAGE);
    expect(response.body).not.toMatch(/[a-f0-9]{64}/);

    const messages = devEmailAdapter.getSentMessages();
    expect(messages).toHaveLength(1);
    expect(messages[0]?.to).toBe(ownerEmail);

    const rawToken = extractTokenFromLink(messages[0]!.html);
    expect(rawToken).toBeTruthy();

    const stored = await prisma.passwordResetToken.findFirst({
      where: { userId: ownerUserId, tokenHash: hashToken(rawToken!) },
      orderBy: { createdAt: 'desc' },
    });
    expect(stored).toBeTruthy();
    expect(stored?.usedAt).toBeNull();
    expect(stored?.tokenHash).not.toBe(rawToken);
    expect(
      stored!.expiresAt.getTime() - stored!.createdAt.getTime(),
    ).toBeCloseTo(parseDurationMs(PASSWORD_RESET_EXPIRY), -3);
  });

  it('forgot-password sends each person to the app they sign in to', async () => {
    const adminEmail = `auth006-admin-${Date.now()}@test.dinely.local`;
    const admin = await prisma.user.create({
      data: { email: adminEmail, passwordHash: await hashPassword('AdminUser123'), role: UserRole.SUPER_ADMIN },
    });
    try {
      await forgotPassword(adminEmail, `192.168.144.${Date.now() % 200}`);
      await forgotPassword(ownerEmail, `192.168.145.${Date.now() % 200}`);
      const [toAdmin, toOwner] = devEmailAdapter.getSentMessages();
      expect(toAdmin?.html).toContain('http://localhost:3102/reset-password?token=');
      expect(toOwner?.html).toContain('http://localhost:3101/reset-password?token=');
    } finally {
      await prisma.passwordResetToken.deleteMany({ where: { userId: admin.id } });
      await prisma.auditLog.deleteMany({ where: { userId: admin.id } });
      await prisma.user.delete({ where: { id: admin.id } });
    }
  });

  it('forgot-password returns same generic response for unknown email', async () => {
    const ip = `192.168.141.${Date.now() % 200}`;
    const before = await prisma.passwordResetToken.count();

    const response = await forgotPassword('unknown@nowhere.dinely.local', ip);
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.data.message).toBe(FORGOT_PASSWORD_GENERIC_MESSAGE);

    const after = await prisma.passwordResetToken.count();
    expect(after).toBe(before);
    expect(devEmailAdapter.getSentMessages()).toHaveLength(0);
  });

  it('forgot-password does not create token for inactive user', async () => {
    const email = `auth006-inactive-${Date.now()}@test.dinely.local`;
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
      const response = await forgotPassword(email, `192.168.142.${Date.now() % 200}`);
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).data.message).toBe(
        FORGOT_PASSWORD_GENERIC_MESSAGE,
      );

      const tokens = await prisma.passwordResetToken.count({
        where: { userId: user.id },
      });
      expect(tokens).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('forgot-password does not create token for soft-deleted user', async () => {
    const email = `auth006-deleted-${Date.now()}@test.dinely.local`;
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
      const response = await forgotPassword(email, `192.168.143.${Date.now() % 200}`);
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).data.message).toBe(
        FORGOT_PASSWORD_GENERIC_MESSAGE,
      );
      expect(devEmailAdapter.getSentMessages()).toHaveLength(0);
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('creates audit log on forgot-password for eligible user', async () => {
    const ip = `192.168.144.${Date.now() % 200}`;
    const before = await prisma.auditLog.count({
      where: { action: 'auth.password_reset.requested', userId: ownerUserId },
    });

    await forgotPassword(ownerEmail, ip);

    const after = await prisma.auditLog.count({
      where: { action: 'auth.password_reset.requested', userId: ownerUserId },
    });
    expect(after).toBeGreaterThan(before);
  });

  it('rate limits forgot-password after 3 requests per IP', async () => {
    const ip = `192.168.145.${Date.now() % 200}`;

    for (let i = 0; i < 3; i++) {
      const attempt = await forgotPassword('any@unknown.dinely.local', ip);
      expect(attempt.statusCode).toBe(200);
    }

    const blocked = await forgotPassword('any@unknown.dinely.local', ip);
    expect(blocked.statusCode).toBe(429);
    expect(JSON.parse(blocked.body).error.code).toBe(ErrorCode.TOO_MANY_REQUESTS);
  });

  it('reset-password changes password, marks token used, and revokes refresh sessions', async () => {
    const ip = `192.168.146.${Date.now() % 200}`;
    const email = `auth006-reset-${Date.now()}@test.dinely.local`;
    const originalPassword = 'OriginalPass123!';
    const newPassword = 'NewSecurePassword123';
    const passwordHash = await hashPassword(originalPassword);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: UserRole.RESTAURANT_STAFF,
        isActive: true,
      },
    });
    await prisma.restaurantStaff.create({
      data: {
        userId: user.id,
        restaurantId: spiceGardenId,
        role: RestaurantStaffRole.STAFF,
        isActive: true,
      },
    });

    try {
      await forgotPassword(email, ip);
      const rawToken = extractTokenFromLink(
        devEmailAdapter.getSentMessages()[0]!.html,
      )!;

      const loginBefore = await login(email, originalPassword, `192.168.147.${Date.now() % 200}`);
      expect(loginBefore.statusCode).toBe(201);
      const refreshCookie = extractCookieValue(
        loginBefore.headers['set-cookie'],
        REFRESH_COOKIE_NAME,
      )!;

      const resetResponse = await resetPassword(rawToken, newPassword, ip);
      expect(resetResponse.statusCode).toBe(200);
      const body = JSON.parse(resetResponse.body);
      expect(body.data.message).toBe('Password reset successfully');
      expect(resetResponse.body).not.toContain(newPassword);
      expect(resetResponse.body).not.toContain('passwordHash');

      const updatedUser = await prisma.user.findUnique({ where: { id: user.id } });
      expect(isBcryptCost12(updatedUser!.passwordHash)).toBe(true);
      expect(await comparePassword(newPassword, updatedUser!.passwordHash)).toBe(
        true,
      );
      expect(
        await comparePassword(originalPassword, updatedUser!.passwordHash),
      ).toBe(false);

      const stored = await prisma.passwordResetToken.findFirst({
        where: { tokenHash: hashToken(rawToken) },
      });
      expect(stored?.usedAt).not.toBeNull();

      const storedRefresh = await prisma.refreshToken.findFirst({
        where: { tokenHash: hashToken(refreshCookie) },
      });
      expect(storedRefresh?.revokedAt).not.toBeNull();

      const refreshAfter = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/refresh',
        headers: { cookie: `${REFRESH_COOKIE_NAME}=${refreshCookie}` },
      });
      expect(refreshAfter.statusCode).toBe(401);

      const loginNew = await login(email, newPassword, `192.168.148.${Date.now() % 200}`);
      expect(loginNew.statusCode).toBe(201);
    } finally {
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
      await prisma.restaurantStaff.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('reset-password rejects unknown token with 422', async () => {
    const response = await resetPassword(
      'a'.repeat(64),
      'NewSecurePassword123',
    );
    expect(response.statusCode).toBe(422);
    expect(JSON.parse(response.body).error.code).toBe(ErrorCode.RESET_TOKEN_INVALID);
  });

  it('reset-password rejects expired token with 422', async () => {
    const email = `auth006-expired-${Date.now()}@test.dinely.local`;
    const passwordHash = await hashPassword('ExpiredReset1');
    const user = await prisma.user.create({
      data: { email, passwordHash, role: UserRole.RESTAURANT_STAFF },
    });
    const rawToken = 'b'.repeat(64);

    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    try {
      const response = await resetPassword(rawToken, 'NewSecurePassword123');
      expect(response.statusCode).toBe(422);
      expect(JSON.parse(response.body).error.code).toBe(
        ErrorCode.RESET_TOKEN_INVALID,
      );
    } finally {
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('reset-password rejects reused token with 422', async () => {
    const ip = `192.168.149.${Date.now() % 200}`;
    const email = `auth006-reuse-${Date.now()}@test.dinely.local`;
    const passwordHash = await hashPassword('ReuseTestPass1!');
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: UserRole.RESTAURANT_STAFF,
        isActive: true,
      },
    });

    try {
      await forgotPassword(email, ip);
      const rawToken = extractTokenFromLink(
        devEmailAdapter.getSentMessages()[0]!.html,
      )!;

      const first = await resetPassword(rawToken, 'AnotherSecure1!', ip);
      expect(first.statusCode).toBe(200);

      const second = await resetPassword(rawToken, 'AnotherSecure2!', ip);
      expect(second.statusCode).toBe(422);
      expect(JSON.parse(second.body).error.code).toBe(
        ErrorCode.RESET_TOKEN_INVALID,
      );
    } finally {
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('reset-password rejects invalid password length with 400', async () => {
    const response = await resetPassword('c'.repeat(64), 'short');
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body).error.code).toBe(ErrorCode.VALIDATION_ERROR);
  });

  it('creates audit log on successful reset-password', async () => {
    const ip = `192.168.150.${Date.now() % 200}`;
    const email = `auth006-audit-${Date.now()}@test.dinely.local`;
    const passwordHash = await hashPassword('AuditResetPass0!');
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: UserRole.RESTAURANT_STAFF,
        isActive: true,
      },
    });

    try {
      await forgotPassword(email, ip);
      const rawToken = extractTokenFromLink(
        devEmailAdapter.getSentMessages()[0]!.html,
      )!;

      const before = await prisma.auditLog.count({
        where: { action: 'auth.password_reset.completed', userId: user.id },
      });

      await resetPassword(rawToken, 'AuditResetPass1!', ip);

      const after = await prisma.auditLog.count({
        where: { action: 'auth.password_reset.completed', userId: user.id },
      });
      expect(after).toBeGreaterThan(before);
    } finally {
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});

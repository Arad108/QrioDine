import 'reflect-metadata';
import {
  Controller,
  Get,
  UseGuards,
  Module,
} from '@nestjs/common';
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
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { CurrentUser } from '../src/common/decorators/current-user.decorator';
import { CurrentTenant } from '../src/common/decorators/current-tenant.decorator';
import { JwtPayload } from '../src/modules/auth/auth.types';
import { ErrorCode } from '../src/common/constants/error-codes';
import { PrismaService } from '../src/database/prisma.service';
import { hashPassword } from '../src/common/utils/hash.util';

function assertDinelyDatabase(): void {
  const url = process.env.DATABASE_URL ?? '';
  if (!url.includes('/dinely') || !url.includes(':5433')) {
    throw new Error('Auth integration tests require DineLy DB on port 5433');
  }
}

@Controller('auth/test-protected')
@UseGuards(JwtAuthGuard)
class TestProtectedController {
  @Get()
  getProfile(
    @CurrentUser() user: JwtPayload,
    @CurrentTenant() tenantId: string | null | undefined,
  ) {
    return { user, tenantId };
  }
}

@Module({
  imports: [AuthModule],
  controllers: [TestProtectedController],
})
class TestAuthModule {}

describe('JwtAuthGuard (AUTH-003 integration)', () => {
  let app: NestFastifyApplication;
  let jwtService: JwtService;
  let prisma: PrismaService;

  const spiceGardenId = '10000000-0000-4000-8000-000000000001';
  const ownerUserId = '10000000-0000-4000-8000-000000000011';
  const ownerEmail = 'owner@spice-garden-dev.dinely.local';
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
        TestAuthModule,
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

  async function callProtected(token?: string) {
    return app.inject({
      method: 'GET',
      url: '/api/v1/auth/test-protected',
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  it('valid JWT allows request and attaches user + tenant context', async () => {
    const token = await jwtService.signAsync({
      sub: ownerUserId,
      email: ownerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const response = await callProtected(token);
    expect(response.statusCode).toBe(200);

    const body = JSON.parse(response.body);
    expect(body.data.user.sub).toBe(ownerUserId);
    expect(body.data.user.restaurantId).toBe(spiceGardenId);
    expect(body.data.tenantId).toBe(spiceGardenId);
  });

  it('SUPER_ADMIN JWT has restaurantId=null and tenantId=null', async () => {
    const admin = await prisma.user.findFirst({
      where: { email: superAdminEmail, deletedAt: null },
    });
    expect(admin).toBeTruthy();

    const token = await jwtService.signAsync({
      sub: admin!.id,
      email: admin!.email,
      role: UserRole.SUPER_ADMIN,
      restaurantId: null,
    });

    const response = await callProtected(token);
    expect(response.statusCode).toBe(200);

    const body = JSON.parse(response.body);
    expect(body.data.user.role).toBe(UserRole.SUPER_ADMIN);
    expect(body.data.user.restaurantId).toBeNull();
    expect(body.data.tenantId).toBeNull();
  });

  it('missing JWT returns 401 TOKEN_INVALID', async () => {
    const response = await callProtected();
    expect(response.statusCode).toBe(401);
    const body = JSON.parse(response.body);
    expect(body.error.code).toBe(ErrorCode.TOKEN_INVALID);
  });

  it('malformed JWT returns 401 TOKEN_INVALID', async () => {
    const response = await callProtected('not.a.valid.jwt');
    expect(response.statusCode).toBe(401);
    const body = JSON.parse(response.body);
    expect(body.error.code).toBe(ErrorCode.TOKEN_INVALID);
  });

  it('tampered JWT signature returns 401 TOKEN_INVALID', async () => {
    const token = await jwtService.signAsync({
      sub: 'user-1',
      email: ownerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });
    const parts = token.split('.');
    parts[2] = `${parts[2]}tampered`;
    const response = await callProtected(parts.join('.'));
    expect(response.statusCode).toBe(401);
    const body = JSON.parse(response.body);
    expect(body.error.code).toBe(ErrorCode.TOKEN_INVALID);
  });

  it('expired JWT returns 401 TOKEN_EXPIRED', async () => {
    const token = jwtService.sign(
      {
        sub: 'user-1',
        email: ownerEmail,
        role: UserRole.RESTAURANT_OWNER,
        restaurantId: spiceGardenId,
      },
      { expiresIn: '-1s' },
    );

    const response = await callProtected(token);
    expect(response.statusCode).toBe(401);
    const body = JSON.parse(response.body);
    expect(body.error.code).toBe(ErrorCode.TOKEN_EXPIRED);
  });

  it('JWT for inactive user returns 401 TOKEN_INVALID', async () => {
    const email = `auth003-inactive-${Date.now()}@test.dinely.local`;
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
      const token = await jwtService.signAsync({
        sub: user.id,
        email: user.email,
        role: user.role,
        restaurantId: spiceGardenId,
      });

      const response = await callProtected(token);
      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe(ErrorCode.TOKEN_INVALID);
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('does not trust client-supplied tenant — restaurantId comes from JWT only', async () => {
    const token = await jwtService.signAsync({
      sub: ownerUserId,
      email: ownerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/test-protected',
      headers: {
        authorization: `Bearer ${token}`,
        'x-restaurant-id': 'attacker-controlled-id',
      },
      query: { restaurantId: 'attacker-controlled-id' },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.data.user.restaurantId).toBe(spiceGardenId);
    expect(body.data.tenantId).toBe(spiceGardenId);
  });
});

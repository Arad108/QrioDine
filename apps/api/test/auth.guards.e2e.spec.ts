import 'reflect-metadata';
import {
  Controller,
  Get,
  Post,
  Body,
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
import { GuardsModule } from '../src/common/guards/guards.module';
import { AuditModule } from '../src/modules/audit/audit.module';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { TenantGuard } from '../src/common/guards/tenant.guard';
import { Roles } from '../src/common/decorators/roles.decorator';
import { CurrentUser } from '../src/common/decorators/current-user.decorator';
import { CurrentTenant } from '../src/common/decorators/current-tenant.decorator';
import { JwtPayload } from '../src/modules/auth/auth.types';
import { ErrorCode } from '../src/common/constants/error-codes';
import { PrismaService } from '../src/database/prisma.service';

function assertDinelyDatabase(): void {
  const url = process.env.DATABASE_URL ?? '';
  if (!url.includes('/dinely') || !url.includes(':5433')) {
    throw new Error('Auth integration tests require DineLy DB on port 5433');
  }
}

@Controller('test/authz')
@UseGuards(JwtAuthGuard, RolesGuard, TenantGuard)
class TestAuthzController {
  @Get('open')
  openRoute(@CurrentUser() user: JwtPayload) {
    return { role: user.role };
  }

  @Get('admin-only')
  @Roles(UserRole.SUPER_ADMIN)
  adminOnly() {
    return { ok: true };
  }

  @Get('owner-only')
  @Roles(UserRole.RESTAURANT_OWNER)
  ownerOnly() {
    return { ok: true };
  }

  @Get('staff-allowed')
  @Roles(UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF)
  staffAllowed(
    @CurrentUser() user: JwtPayload,
    @CurrentTenant() tenantId: string | null | undefined,
  ) {
    return { role: user.role, tenantId };
  }

  @Get('restaurants/:restaurantId/data')
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.RESTAURANT_OWNER,
    UserRole.RESTAURANT_STAFF,
  )
  restaurantData(@CurrentTenant() tenantId: string | null | undefined) {
    return { tenantId };
  }

  @Post('restaurants/:restaurantId/data')
  @Roles(UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF)
  postRestaurantData(
    @Body() body: { restaurantId?: string },
    @CurrentTenant() tenantId: string | null | undefined,
  ) {
    return { tenantId, bodyRestaurantId: body.restaurantId ?? null };
  }
}

@Module({
  imports: [AuthModule, AuditModule, GuardsModule],
  controllers: [TestAuthzController],
  providers: [JwtAuthGuard, RolesGuard, TenantGuard],
})
class TestAuthzModule {}

describe('RolesGuard and TenantGuard (AUTH-005 integration)', () => {
  let app: NestFastifyApplication;
  let jwtService: JwtService;
  let prisma: PrismaService;

  const spiceGardenId = '10000000-0000-4000-8000-000000000001';
  const coastalCafeId = '20000000-0000-4000-8000-000000000001';
  const spiceOwnerId = '10000000-0000-4000-8000-000000000011';
  const spiceStaffId = '10000000-0000-4000-8000-000000000012';
  const coastalOwnerId = '20000000-0000-4000-8000-000000000011';

  const spiceOwnerEmail = 'owner@spice-garden-dev.dinely.local';
  const spiceStaffEmail = 'staff@spice-garden-dev.dinely.local';
  const coastalOwnerEmail = 'owner@coastal-cafe-dev.dinely.local';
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
        TestAuthzModule,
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

  async function signToken(payload: JwtPayload): Promise<string> {
    return jwtService.signAsync(payload);
  }

  async function request(
    method: 'GET' | 'POST',
    url: string,
    token?: string,
    options?: {
      body?: Record<string, unknown>;
      query?: Record<string, string>;
      headers?: Record<string, string>;
    },
  ) {
    const queryString = options?.query
      ? `?${new URLSearchParams(options.query).toString()}`
      : '';

    return app.inject({
      method,
      url: `${url}${queryString}`,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...options?.headers,
      },
      payload: options?.body,
    });
  }

  it('unauthenticated request to protected route returns 401', async () => {
    const response = await request('GET', '/api/v1/test/authz/admin-only');
    expect(response.statusCode).toBe(401);
    const body = JSON.parse(response.body);
    expect(body.error.code).toBe(ErrorCode.TOKEN_INVALID);
  });

  it('route without @Roles metadata allows any authenticated role', async () => {
    const token = await signToken({
      sub: spiceStaffId,
      email: spiceStaffEmail,
      role: UserRole.RESTAURANT_STAFF,
      restaurantId: spiceGardenId,
    });

    const response = await request('GET', '/api/v1/test/authz/open', token);
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).data.role).toBe(UserRole.RESTAURANT_STAFF);
  });

  it('RESTAURANT_OWNER cannot access SUPER_ADMIN-only route → 403', async () => {
    const token = await signToken({
      sub: spiceOwnerId,
      email: spiceOwnerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const before = await prisma.auditLog.count({
      where: { action: 'authz.role_denied', userId: spiceOwnerId },
    });

    const response = await request('GET', '/api/v1/test/authz/admin-only', token);
    expect(response.statusCode).toBe(403);
    const body = JSON.parse(response.body);
    expect(body.error.code).toBe(ErrorCode.FORBIDDEN);

    const after = await prisma.auditLog.count({
      where: { action: 'authz.role_denied', userId: spiceOwnerId },
    });
    expect(after).toBeGreaterThan(before);
  });

  it('RESTAURANT_STAFF cannot access RESTAURANT_OWNER-only route → 403', async () => {
    const token = await signToken({
      sub: spiceStaffId,
      email: spiceStaffEmail,
      role: UserRole.RESTAURANT_STAFF,
      restaurantId: spiceGardenId,
    });

    const response = await request('GET', '/api/v1/test/authz/owner-only', token);
    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body).error.code).toBe(ErrorCode.FORBIDDEN);
  });

  it('RESTAURANT_OWNER can access owner-only route', async () => {
    const token = await signToken({
      sub: spiceOwnerId,
      email: spiceOwnerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const response = await request('GET', '/api/v1/test/authz/owner-only', token);
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).data.ok).toBe(true);
  });

  it('RESTAURANT_STAFF can access staff-allowed route with tenant context', async () => {
    const token = await signToken({
      sub: spiceStaffId,
      email: spiceStaffEmail,
      role: UserRole.RESTAURANT_STAFF,
      restaurantId: spiceGardenId,
    });

    const response = await request('GET', '/api/v1/test/authz/staff-allowed', token);
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.data.role).toBe(UserRole.RESTAURANT_STAFF);
    expect(body.data.tenantId).toBe(spiceGardenId);
  });

  it('Restaurant A user can access Restaurant A resource', async () => {
    const token = await signToken({
      sub: spiceOwnerId,
      email: spiceOwnerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const response = await request(
      'GET',
      `/api/v1/test/authz/restaurants/${spiceGardenId}/data`,
      token,
    );
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).data.tenantId).toBe(spiceGardenId);
  });

  it('Restaurant A user accessing Restaurant B resource → 403 tenant mismatch', async () => {
    const token = await signToken({
      sub: spiceOwnerId,
      email: spiceOwnerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const before = await prisma.auditLog.count({
      where: { action: 'authz.tenant_mismatch', userId: spiceOwnerId },
    });

    const response = await request(
      'GET',
      `/api/v1/test/authz/restaurants/${coastalCafeId}/data`,
      token,
    );
    expect(response.statusCode).toBe(403);
    const body = JSON.parse(response.body);
    expect(body.error.code).toBe(ErrorCode.TENANT_MISMATCH);
    expect(body.error.message).toBe('Tenant mismatch');

    const after = await prisma.auditLog.count({
      where: { action: 'authz.tenant_mismatch', userId: spiceOwnerId },
    });
    expect(after).toBeGreaterThan(before);
  });

  it('rejects malicious restaurantId in request body', async () => {
    const token = await signToken({
      sub: spiceOwnerId,
      email: spiceOwnerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const response = await request(
      'POST',
      `/api/v1/test/authz/restaurants/${spiceGardenId}/data`,
      token,
      { body: { restaurantId: coastalCafeId } },
    );
    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body).error.code).toBe(ErrorCode.TENANT_MISMATCH);
  });

  it('rejects malicious restaurantId in query parameters', async () => {
    const token = await signToken({
      sub: spiceOwnerId,
      email: spiceOwnerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const response = await request(
      'GET',
      `/api/v1/test/authz/restaurants/${spiceGardenId}/data`,
      token,
      { query: { restaurantId: coastalCafeId } },
    );
    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body).error.code).toBe(ErrorCode.TENANT_MISMATCH);
  });

  it('rejects malicious x-restaurant-id header', async () => {
    const token = await signToken({
      sub: spiceOwnerId,
      email: spiceOwnerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: spiceGardenId,
    });

    const response = await request(
      'GET',
      `/api/v1/test/authz/restaurants/${spiceGardenId}/data`,
      token,
      { headers: { 'x-restaurant-id': coastalCafeId } },
    );
    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body).error.code).toBe(ErrorCode.TENANT_MISMATCH);
  });

  it('Coastal Cafe owner cannot access Spice Garden resource', async () => {
    const token = await signToken({
      sub: coastalOwnerId,
      email: coastalOwnerEmail,
      role: UserRole.RESTAURANT_OWNER,
      restaurantId: coastalCafeId,
    });

    const response = await request(
      'GET',
      `/api/v1/test/authz/restaurants/${spiceGardenId}/data`,
      token,
    );
    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body).error.code).toBe(ErrorCode.TENANT_MISMATCH);
  });

  it('SUPER_ADMIN can access any route and has tenantId=null without route param', async () => {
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

    const adminRoute = await request('GET', '/api/v1/test/authz/admin-only', token);
    expect(adminRoute.statusCode).toBe(200);

    const staffRoute = await request('GET', '/api/v1/test/authz/staff-allowed', token);
    expect(staffRoute.statusCode).toBe(200);
    expect(JSON.parse(staffRoute.body).data.tenantId).toBeNull();
  });

  it('SUPER_ADMIN accessing restaurant route sets tenantId from route and audits access', async () => {
    const admin = await prisma.user.findFirst({
      where: { email: superAdminEmail, deletedAt: null },
    });

    const before = await prisma.auditLog.count({
      where: {
        action: 'auth.super_admin.restaurant_access',
        userId: admin!.id,
        restaurantId: spiceGardenId,
      },
    });

    const token = await signToken({
      sub: admin!.id,
      email: admin!.email,
      role: UserRole.SUPER_ADMIN,
      restaurantId: null,
    });

    const response = await request(
      'GET',
      `/api/v1/test/authz/restaurants/${spiceGardenId}/data`,
      token,
    );
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).data.tenantId).toBe(spiceGardenId);

    const after = await prisma.auditLog.count({
      where: {
        action: 'auth.super_admin.restaurant_access',
        userId: admin!.id,
        restaurantId: spiceGardenId,
      },
    });
    expect(after).toBeGreaterThan(before);
  });

  it('staff cannot escalate to owner-only route', async () => {
    const token = await signToken({
      sub: spiceStaffId,
      email: spiceStaffEmail,
      role: UserRole.RESTAURANT_STAFF,
      restaurantId: spiceGardenId,
    });

    const response = await request('GET', '/api/v1/test/authz/owner-only', token);
    expect(response.statusCode).toBe(403);
  });
});

import 'reflect-metadata';
import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorCode } from '../src/common/constants/error-codes';
import { ROLES_KEY, Roles } from '../src/common/decorators/roles.decorator';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { TenantGuard } from '../src/common/guards/tenant.guard';

describe('@Roles() decorator metadata', () => {
  it('stores role metadata on handler', () => {
    class TestController {
      @Roles(UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF)
      handler() {}
    }

    const roles = Reflect.getMetadata(
      ROLES_KEY,
      TestController.prototype.handler,
    );
    expect(roles).toEqual([
      UserRole.RESTAURANT_OWNER,
      UserRole.RESTAURANT_STAFF,
    ]);
  });
});

describe('RolesGuard (unit)', () => {
  let guard: RolesGuard;
  let reflector: Reflector;
  let auditService: { logAuthorizationDenied: ReturnType<typeof vi.fn> };

  const createContext = (user?: {
    sub: string;
    role: UserRole;
    restaurantId: string | null;
    email: string;
  }) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          user,
          ip: '127.0.0.1',
          headers: {},
        }),
      }),
      getHandler: () => handler,
      getClass: () => TestController,
    }) as unknown as ExecutionContext;

  class TestController {
    @Roles(UserRole.SUPER_ADMIN)
    handler() {}
  }
  const handler = TestController.prototype.handler;

  beforeEach(() => {
    auditService = { logAuthorizationDenied: vi.fn() };
    reflector = new Reflector();
    guard = new RolesGuard(reflector, auditService as never);
  });

  it('allows when no roles metadata is present', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const result = await guard.canActivate(createContext());
    expect(result).toBe(true);
  });

  it('allows SUPER_ADMIN regardless of required roles', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([
      UserRole.RESTAURANT_OWNER,
    ]);

    const result = await guard.canActivate(
      createContext({
        sub: 'admin',
        email: 'admin@dinely.dev',
        role: UserRole.SUPER_ADMIN,
        restaurantId: null,
      }),
    );
    expect(result).toBe(true);
  });

  it('denies insufficient role with 403', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([
      UserRole.SUPER_ADMIN,
    ]);

    await expect(
      guard.canActivate(
        createContext({
          sub: 'owner',
          email: 'owner@test.local',
          role: UserRole.RESTAURANT_OWNER,
          restaurantId: 'rest-1',
        }),
      ),
    ).rejects.toMatchObject({
      response: { code: ErrorCode.FORBIDDEN },
    });
    expect(auditService.logAuthorizationDenied).toHaveBeenCalledOnce();
  });

  it('throws 401 when user is missing', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([
      UserRole.RESTAURANT_OWNER,
    ]);

    await expect(guard.canActivate(createContext())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});

describe('TenantGuard (unit)', () => {
  let guard: TenantGuard;
  let auditService: {
    logTenantMismatch: ReturnType<typeof vi.fn>;
    logSuperAdminRestaurantAccess: ReturnType<typeof vi.fn>;
  };

  const createContext = (request: Record<string, unknown>) =>
    ({
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    auditService = {
      logTenantMismatch: vi.fn(),
      logSuperAdminRestaurantAccess: vi.fn(),
    };
    guard = new TenantGuard(auditService as never);
  });

  it('sets tenantId from JWT for restaurant users', async () => {
    const request = {
      user: {
        sub: 'owner',
        email: 'owner@test.local',
        role: UserRole.RESTAURANT_OWNER,
        restaurantId: 'rest-a',
      },
      params: {},
      query: {},
      body: {},
      headers: {},
      ip: '127.0.0.1',
    };

    const result = await guard.canActivate(createContext(request));
    expect(result).toBe(true);
    expect(request).toMatchObject({ tenantId: 'rest-a' });
  });

  it('rejects cross-tenant route param', async () => {
    const request = {
      user: {
        sub: 'owner',
        email: 'owner@test.local',
        role: UserRole.RESTAURANT_OWNER,
        restaurantId: 'rest-a',
      },
      params: { restaurantId: 'rest-b' },
      query: {},
      body: {},
      headers: {},
      ip: '127.0.0.1',
    };

    await expect(guard.canActivate(createContext(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(auditService.logTenantMismatch).toHaveBeenCalledOnce();
  });

  it('SUPER_ADMIN gets null tenantId without route param', async () => {
    const request = {
      user: {
        sub: 'admin',
        email: 'admin@dinely.dev',
        role: UserRole.SUPER_ADMIN,
        restaurantId: null,
      },
      params: {},
      query: {},
      body: {},
      headers: {},
      ip: '127.0.0.1',
      method: 'GET',
      url: '/test',
    };

    const result = await guard.canActivate(createContext(request));
    expect(result).toBe(true);
    expect(request).toMatchObject({
      tenantId: null,
      isSuperAdminBypass: true,
    });
  });

  it('SUPER_ADMIN uses route restaurantId and audits access', async () => {
    const request = {
      user: {
        sub: 'admin',
        email: 'admin@dinely.dev',
        role: UserRole.SUPER_ADMIN,
        restaurantId: null,
      },
      params: { restaurantId: 'rest-b' },
      query: {},
      body: {},
      headers: {},
      ip: '127.0.0.1',
      method: 'GET',
      url: '/admin/restaurants/rest-b',
    };

    const result = await guard.canActivate(createContext(request));
    expect(result).toBe(true);
    expect(request).toMatchObject({ tenantId: 'rest-b' });
    expect(auditService.logSuperAdminRestaurantAccess).toHaveBeenCalledOnce();
  });
});

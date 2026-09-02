import 'reflect-metadata';
import { ForbiddenException, UnauthorizedException, UnprocessableEntityException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorCode } from '../src/common/constants/error-codes';
import { FORGOT_PASSWORD_GENERIC_MESSAGE } from '../src/modules/auth/auth.types';

vi.mock('../src/common/utils/hash.util', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/common/utils/hash.util')>();
  return {
    ...actual,
    comparePassword: vi.fn().mockResolvedValue(true),
    generateOpaqueToken: vi.fn().mockReturnValue('a'.repeat(64)),
    hashToken: vi.fn().mockReturnValue('hashed-token'),
  };
});

import { AuthService } from '../src/modules/auth/auth.service';
import { comparePassword } from '../src/common/utils/hash.util';

const baseUser = {
  id: 'user-1',
  email: 'owner@test.dinely.local',
  passwordHash: '$2b$12$hash',
  role: UserRole.RESTAURANT_OWNER,
  firstName: 'Test',
  lastName: 'Owner',
  phone: null,
  isActive: true,
  emailVerifiedAt: null,
  lastLoginAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
};

describe('AuthService', () => {
  let service: AuthService;
  let usersRepository: {
    findByEmail: ReturnType<typeof vi.fn>;
    findById?: ReturnType<typeof vi.fn>;
    updatePassword?: ReturnType<typeof vi.fn>;
  };
  let usersService: {
    updateLastLogin: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
  };
  let refreshTokenRepository: {
    createToken: ReturnType<typeof vi.fn>;
    findByTokenHashAny?: ReturnType<typeof vi.fn>;
    revokeToken?: ReturnType<typeof vi.fn>;
    revokeAllForUser?: ReturnType<typeof vi.fn>;
  };
  let passwordResetTokenRepository: {
    createToken: ReturnType<typeof vi.fn>;
    findByTokenHashAny: ReturnType<typeof vi.fn>;
    markAsUsed: ReturnType<typeof vi.fn>;
  };
  let notificationsService: {
    sendPasswordResetEmail: ReturnType<typeof vi.fn>;
  };
  let auditService: {
    logLoginSuccess: ReturnType<typeof vi.fn>;
    logLoginFailure: ReturnType<typeof vi.fn>;
    logPasswordResetRequested?: ReturnType<typeof vi.fn>;
    logPasswordResetCompleted?: ReturnType<typeof vi.fn>;
  };
  let jwtService: {
    signAsync: ReturnType<typeof vi.fn>;
  };
  let configService: {
    get: ReturnType<typeof vi.fn>;
  };
  let prisma: {
    restaurantStaff: { findFirst: ReturnType<typeof vi.fn> };
  };

  beforeEach(() => {
    vi.mocked(comparePassword).mockResolvedValue(true);

    usersRepository = { findByEmail: vi.fn() };
    usersService = {
      updateLastLogin: vi.fn().mockResolvedValue(baseUser),
      findById: vi.fn().mockResolvedValue(baseUser),
    };
    refreshTokenRepository = {
      createToken: vi.fn().mockResolvedValue({ id: 'rt-1' }),
      findByTokenHashAny: vi.fn(),
      revokeToken: vi.fn(),
      revokeAllForUser: vi.fn(),
    };
    passwordResetTokenRepository = {
      createToken: vi.fn().mockResolvedValue({ id: 'prt-1' }),
      findByTokenHashAny: vi.fn(),
      markAsUsed: vi.fn(),
    };
    notificationsService = {
      sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
    };
    auditService = {
      logLoginSuccess: vi.fn(),
      logLoginFailure: vi.fn(),
    };
    jwtService = { signAsync: vi.fn().mockResolvedValue('signed.jwt.token') };
    configService = {
      get: vi.fn((key: string) => {
        if (key === 'jwt.refreshExpiry') return '7d';
        if (key === 'app.restaurantAppUrl') return 'http://localhost:3101';
        return undefined;
      }),
    };
    prisma = {
      restaurantStaff: {
        findFirst: vi.fn().mockResolvedValue({ restaurantId: 'rest-1' }),
      },
    };

    service = new AuthService(
      usersRepository as never,
      usersService as never,
      refreshTokenRepository as never,
      passwordResetTokenRepository as never,
      notificationsService as never,
      auditService as never,
      jwtService as never,
      configService as never,
      prisma as never,
    );
  });

  function buildService(
    overrides: {
      usersRepository?: Record<string, unknown>;
      refreshTokenRepository?: Record<string, unknown>;
      passwordResetTokenRepository?: Record<string, unknown>;
      notificationsService?: Record<string, unknown>;
      auditService?: Record<string, unknown>;
      usersRepositoryExtended?: Record<string, unknown>;
    } = {},
  ): AuthService {
    return new AuthService(
      {
        ...usersRepository,
        ...overrides.usersRepository,
        ...overrides.usersRepositoryExtended,
      } as never,
      usersService as never,
      {
        ...refreshTokenRepository,
        ...overrides.refreshTokenRepository,
      } as never,
      {
        ...passwordResetTokenRepository,
        ...overrides.passwordResetTokenRepository,
      } as never,
      {
        ...notificationsService,
        ...overrides.notificationsService,
      } as never,
      { ...auditService, ...overrides.auditService } as never,
      jwtService as never,
      configService as never,
      prisma as never,
    );
  }

  it('returns access token and user without password on successful login', async () => {
    usersRepository.findByEmail.mockResolvedValue(baseUser);

    const result = await service.login('Owner@TEST.dinely.local', 'password123');

    expect(result.accessToken).toBe('signed.jwt.token');
    expect(result.refreshToken).toBe('a'.repeat(64));
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(result.user.restaurantId).toBe('rest-1');
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: baseUser.id,
      email: baseUser.email,
      role: baseUser.role,
      restaurantId: 'rest-1',
    });
    expect(refreshTokenRepository.createToken).toHaveBeenCalledOnce();
    expect(auditService.logLoginSuccess).toHaveBeenCalledOnce();
  });

  it('throws UnauthorizedException for unknown email', async () => {
    usersRepository.findByEmail.mockResolvedValue(null);

    await expect(
      service.login('missing@test.dinely.local', 'password123'),
    ).rejects.toMatchObject({
      response: {
        code: ErrorCode.INVALID_CREDENTIALS,
        message: 'Invalid credentials',
      },
    });
    expect(auditService.logLoginFailure).toHaveBeenCalledOnce();
  });

  it('throws ForbiddenException for inactive account', async () => {
    usersRepository.findByEmail.mockResolvedValue({
      ...baseUser,
      isActive: false,
    });

    await expect(
      service.login(baseUser.email, 'password123'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('throws UnauthorizedException for invalid password', async () => {
    usersRepository.findByEmail.mockResolvedValue(baseUser);
    vi.mocked(comparePassword).mockResolvedValue(false);

    await expect(
      service.login(baseUser.email, 'wrong-password'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('sets restaurantId null for SUPER_ADMIN', async () => {
    usersRepository.findByEmail.mockResolvedValue({
      ...baseUser,
      role: UserRole.SUPER_ADMIN,
      email: 'admin@dinely.dev',
    });

    const result = await service.login('admin@dinely.dev', 'password123');

    expect(result.user.restaurantId).toBeNull();
    expect(jwtService.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ restaurantId: null }),
    );
  });

  describe('refresh', () => {
    let refreshTokenRepositoryExtended: {
      findByTokenHashAny: ReturnType<typeof vi.fn>;
      revokeToken: ReturnType<typeof vi.fn>;
      revokeAllForUser: ReturnType<typeof vi.fn>;
      createToken: ReturnType<typeof vi.fn>;
    };
    let usersRepositoryExtended: {
      findById: ReturnType<typeof vi.fn>;
    };
    let auditServiceExtended: {
      logRefreshTokenRotation: ReturnType<typeof vi.fn>;
      logRefreshTokenReuse: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
      refreshTokenRepositoryExtended = {
        findByTokenHashAny: vi.fn(),
        revokeToken: vi.fn(),
        revokeAllForUser: vi.fn(),
        createToken: vi.fn().mockResolvedValue({ id: 'rt-new' }),
      };
      usersRepositoryExtended = {
        findById: vi.fn().mockResolvedValue(baseUser),
      };
      auditServiceExtended = {
        logRefreshTokenRotation: vi.fn(),
        logRefreshTokenReuse: vi.fn(),
      };

      service = buildService({
        refreshTokenRepository: refreshTokenRepositoryExtended,
        usersRepositoryExtended,
        auditService: auditServiceExtended,
      });
    });

    it('returns new access and refresh tokens on valid refresh', async () => {
      refreshTokenRepositoryExtended.findByTokenHashAny.mockResolvedValue({
        id: 'rt-1',
        userId: baseUser.id,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 86_400_000),
      });

      const result = await service.refresh('raw-refresh-token');

      expect(result.accessToken).toBe('signed.jwt.token');
      expect(result.refreshToken).toBe('a'.repeat(64));
      expect(refreshTokenRepositoryExtended.revokeToken).toHaveBeenCalledWith('rt-1');
      expect(auditServiceExtended.logRefreshTokenRotation).toHaveBeenCalledOnce();
    });

    it('revokes all tokens and audits when a revoked refresh token is reused', async () => {
      refreshTokenRepositoryExtended.findByTokenHashAny.mockResolvedValue({
        id: 'rt-revoked',
        userId: baseUser.id,
        revokedAt: new Date(),
        expiresAt: new Date(Date.now() + 86_400_000),
      });

      await expect(service.refresh('revoked-token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );

      expect(refreshTokenRepositoryExtended.revokeAllForUser).toHaveBeenCalledWith(
        baseUser.id,
      );
      expect(auditServiceExtended.logRefreshTokenReuse).toHaveBeenCalledOnce();
    });

    it('throws when refresh token is missing', async () => {
      await expect(service.refresh(undefined)).rejects.toMatchObject({
        response: { code: ErrorCode.TOKEN_INVALID },
      });
    });
  });

  describe('logout', () => {
    let refreshTokenRepositoryExtended: {
      findByTokenHashAny: ReturnType<typeof vi.fn>;
      revokeToken: ReturnType<typeof vi.fn>;
    };
    let usersRepositoryExtended: {
      findById: ReturnType<typeof vi.fn>;
    };
    let auditServiceExtended: {
      logLogout: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
      refreshTokenRepositoryExtended = {
        findByTokenHashAny: vi.fn(),
        revokeToken: vi.fn(),
      };
      usersRepositoryExtended = {
        findById: vi.fn().mockResolvedValue(baseUser),
      };
      auditServiceExtended = {
        logLogout: vi.fn(),
      };

      service = buildService({
        refreshTokenRepository: refreshTokenRepositoryExtended,
        usersRepositoryExtended,
        auditService: auditServiceExtended,
      });
    });

    it('revokes active refresh token and logs audit event', async () => {
      refreshTokenRepositoryExtended.findByTokenHashAny.mockResolvedValue({
        id: 'rt-1',
        userId: baseUser.id,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 86_400_000),
      });

      const result = await service.logout('raw-refresh-token');

      expect(result.message).toBe('Logged out successfully');
      expect(refreshTokenRepositoryExtended.revokeToken).toHaveBeenCalledWith(
        'rt-1',
      );
      expect(auditServiceExtended.logLogout).toHaveBeenCalledOnce();
    });

    it('is idempotent when cookie is missing', async () => {
      const result = await service.logout(undefined);

      expect(result.message).toBe('Logged out successfully');
      expect(refreshTokenRepositoryExtended.revokeToken).not.toHaveBeenCalled();
      expect(auditServiceExtended.logLogout).not.toHaveBeenCalled();
    });

    it('is idempotent when token is already revoked', async () => {
      refreshTokenRepositoryExtended.findByTokenHashAny.mockResolvedValue({
        id: 'rt-revoked',
        userId: baseUser.id,
        revokedAt: new Date(),
        expiresAt: new Date(Date.now() + 86_400_000),
      });

      const result = await service.logout('revoked-token');

      expect(result.message).toBe('Logged out successfully');
      expect(refreshTokenRepositoryExtended.revokeToken).not.toHaveBeenCalled();
      expect(auditServiceExtended.logLogout).not.toHaveBeenCalled();
    });

    it('is idempotent when token is unknown', async () => {
      refreshTokenRepositoryExtended.findByTokenHashAny.mockResolvedValue(null);

      const result = await service.logout('unknown-token');

      expect(result.message).toBe('Logged out successfully');
      expect(refreshTokenRepositoryExtended.revokeToken).not.toHaveBeenCalled();
    });
  });

  describe('password reset', () => {
    beforeEach(() => {
      usersRepository.findByEmail = vi.fn();
      usersRepository.findById = vi.fn().mockResolvedValue(baseUser);
      usersRepository.updatePassword = vi
        .fn()
        .mockResolvedValue({ ...baseUser, passwordHash: '$2b$12$newhash' });
      auditService.logPasswordResetRequested = vi.fn();
      auditService.logPasswordResetCompleted = vi.fn();
    });

    it('forgotPassword returns generic message and sends email for active user', async () => {
      usersRepository.findByEmail.mockResolvedValue(baseUser);

      const result = await service.forgotPassword(baseUser.email);

      expect(result.message).toBe(FORGOT_PASSWORD_GENERIC_MESSAGE);
      expect(passwordResetTokenRepository.createToken).toHaveBeenCalledOnce();
      expect(notificationsService.sendPasswordResetEmail).toHaveBeenCalledOnce();
      expect(auditService.logPasswordResetRequested).toHaveBeenCalledOnce();
    });

    it('forgotPassword returns generic message without side effects for unknown email', async () => {
      usersRepository.findByEmail.mockResolvedValue(null);

      const result = await service.forgotPassword('missing@test.local');

      expect(result.message).toBe(FORGOT_PASSWORD_GENERIC_MESSAGE);
      expect(passwordResetTokenRepository.createToken).not.toHaveBeenCalled();
      expect(notificationsService.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('resetPassword updates password, marks token used, and revokes refresh tokens', async () => {
      passwordResetTokenRepository.findByTokenHashAny.mockResolvedValue({
        id: 'prt-1',
        userId: baseUser.id,
        usedAt: null,
        expiresAt: new Date(Date.now() + 3_600_000),
      });

      const result = await service.resetPassword('raw-token', 'NewPassword123');

      expect(result.message).toBe('Password reset successfully');
      expect(usersRepository.updatePassword).toHaveBeenCalledOnce();
      expect(passwordResetTokenRepository.markAsUsed).toHaveBeenCalledWith('prt-1');
      expect(refreshTokenRepository.revokeAllForUser).toHaveBeenCalledWith(
        baseUser.id,
      );
      expect(auditService.logPasswordResetCompleted).toHaveBeenCalledOnce();
    });

    it('resetPassword rejects expired token with 422', async () => {
      passwordResetTokenRepository.findByTokenHashAny.mockResolvedValue({
        id: 'prt-expired',
        userId: baseUser.id,
        usedAt: null,
        expiresAt: new Date(Date.now() - 1_000),
      });

      await expect(
        service.resetPassword('expired-token', 'NewPassword123'),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });
  });

  describe('getMe', () => {
    it('returns profile with tenant context from JWT', async () => {
      const result = await service.getMe({
        sub: baseUser.id,
        email: baseUser.email,
        role: UserRole.RESTAURANT_OWNER,
        restaurantId: 'rest-1',
      });

      expect(result.user).toEqual({
        id: baseUser.id,
        email: baseUser.email,
        role: UserRole.RESTAURANT_OWNER,
        restaurantId: 'rest-1',
        firstName: baseUser.firstName,
        lastName: baseUser.lastName,
      });
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(usersService.findById).toHaveBeenCalledWith(baseUser.id);
    });

    it('preserves SUPER_ADMIN restaurantId null from JWT', async () => {
      usersService.findById = vi.fn().mockResolvedValue({
        ...baseUser,
        role: UserRole.SUPER_ADMIN,
      });

      const result = await service.getMe({
        sub: baseUser.id,
        email: baseUser.email,
        role: UserRole.SUPER_ADMIN,
        restaurantId: null,
      });

      expect(result.user.restaurantId).toBeNull();
    });
  });
});

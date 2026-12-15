import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { User, UserRole } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { addDuration } from '../../common/utils/duration.util';
import {
  comparePassword,
  generateOpaqueToken,
  hashPassword,
  hashToken,
} from '../../common/utils/hash.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersRepository } from '../users/users.repository';
import { UsersService } from '../users/users.service';
import { normalizeEmail } from '../users/users.types';
import {
  FORGOT_PASSWORD_GENERIC_MESSAGE,
  INVALID_RESET_TOKEN_MESSAGE,
  JwtPayload,
  LoginContext,
  LoginResult,
  LoginUserResponse,
  LogoutResult,
  MeResponse,
  PASSWORD_RESET_EXPIRY,
  RefreshResult,
} from './auth.types';
import { PasswordResetTokenRepository } from './password-reset-token.repository';
import { RefreshTokenRepository } from './refresh-token.repository';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid credentials';
const INVALID_REFRESH_TOKEN_MESSAGE = 'Invalid refresh token';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly usersService: UsersService,
    private readonly refreshTokenRepository: RefreshTokenRepository,
    private readonly passwordResetTokenRepository: PasswordResetTokenRepository,
    private readonly notificationsService: NotificationsService,
    private readonly auditService: AuditService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async login(
    email: string,
    password: string,
    context: LoginContext = {},
  ): Promise<LoginResult> {
    const normalizedEmail = normalizeEmail(email);
    const user = await this.usersRepository.findByEmail(normalizedEmail);

    if (!user) {
      await this.auditService.logLoginFailure({
        email: normalizedEmail,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        reason: 'invalid_credentials',
      });
      throw new UnauthorizedException({
        code: ErrorCode.INVALID_CREDENTIALS,
        message: INVALID_CREDENTIALS_MESSAGE,
      });
    }

    if (!user.isActive) {
      await this.auditService.logLoginFailure({
        userId: user.id,
        email: normalizedEmail,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        reason: 'account_inactive',
      });
      throw new ForbiddenException({
        code: ErrorCode.ACCOUNT_INACTIVE,
        message: 'Account is inactive',
      });
    }

    const passwordValid = await comparePassword(password, user.passwordHash);
    if (!passwordValid) {
      await this.auditService.logLoginFailure({
        userId: user.id,
        email: normalizedEmail,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        reason: 'invalid_credentials',
      });
      throw new UnauthorizedException({
        code: ErrorCode.INVALID_CREDENTIALS,
        message: INVALID_CREDENTIALS_MESSAGE,
      });
    }

    const restaurantId = await this.resolveRestaurantId(user);

    if (
      user.role !== UserRole.SUPER_ADMIN &&
      restaurantId === null
    ) {
      await this.auditService.logLoginFailure({
        userId: user.id,
        email: normalizedEmail,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        reason: 'no_restaurant_access',
      });
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'No restaurant access configured for this account',
      });
    }

    const accessToken = await this.createAccessToken(user, restaurantId);
    const refreshToken = await this.createRefreshTokenRecord(user.id);

    await this.usersService.updateLastLogin(user.id);

    await this.auditService.logLoginSuccess({
      userId: user.id,
      restaurantId,
      email: user.email,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return {
      accessToken,
      refreshToken,
      user: this.toLoginUser(user, restaurantId),
    };
  }

  async createAccessToken(
    user: User,
    restaurantId: string | null,
  ): Promise<string> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      restaurantId,
    };

    return this.jwtService.signAsync(payload);
  }

  decodeAccessToken(token: string): JwtPayload {
    return this.jwtService.verify<JwtPayload>(token);
  }

  async refresh(
    rawRefreshToken: string | undefined,
    context: LoginContext = {},
  ): Promise<RefreshResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_INVALID,
        message: INVALID_REFRESH_TOKEN_MESSAGE,
      });
    }

    const tokenHash = hashToken(rawRefreshToken);
    const stored = await this.refreshTokenRepository.findByTokenHashAny(tokenHash);

    if (!stored) {
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_INVALID,
        message: INVALID_REFRESH_TOKEN_MESSAGE,
      });
    }

    if (stored.revokedAt !== null) {
      await this.refreshTokenRepository.revokeAllForUser(stored.userId);
      await this.auditService.logRefreshTokenReuse({
        userId: stored.userId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_INVALID,
        message: INVALID_REFRESH_TOKEN_MESSAGE,
      });
    }

    if (stored.expiresAt <= new Date()) {
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_INVALID,
        message: INVALID_REFRESH_TOKEN_MESSAGE,
      });
    }

    const user = await this.usersRepository.findById(stored.userId);
    if (!user || !user.isActive) {
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_INVALID,
        message: INVALID_REFRESH_TOKEN_MESSAGE,
      });
    }

    const restaurantId = await this.resolveRestaurantId(user);

    if (user.role !== UserRole.SUPER_ADMIN && restaurantId === null) {
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_INVALID,
        message: INVALID_REFRESH_TOKEN_MESSAGE,
      });
    }

    await this.refreshTokenRepository.revokeToken(stored.id);

    const accessToken = await this.createAccessToken(user, restaurantId);
    const refreshToken = await this.createRefreshTokenRecord(user.id);

    await this.auditService.logRefreshTokenRotation({
      userId: user.id,
      restaurantId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return { accessToken, refreshToken };
  }

  /**
   * Idempotent logout: revokes only the refresh token represented by the cookie.
   * Missing, unknown, expired, or already-revoked cookies do not cause errors.
   */
  async logout(
    rawRefreshToken: string | undefined,
    context: LoginContext = {},
  ): Promise<LogoutResult> {
    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      const stored =
        await this.refreshTokenRepository.findByTokenHashAny(tokenHash);

      if (stored && stored.revokedAt === null) {
        await this.refreshTokenRepository.revokeToken(stored.id);

        const user = await this.usersRepository.findById(stored.userId);
        const restaurantId = user
          ? await this.resolveRestaurantId(user)
          : null;

        await this.auditService.logLogout({
          userId: stored.userId,
          restaurantId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        });
      }
    }

    return { message: 'Logged out successfully' };
  }

  async forgotPassword(
    email: string,
    context: LoginContext = {},
  ): Promise<{ message: string }> {
    const normalizedEmail = normalizeEmail(email);
    const user = await this.usersRepository.findByEmail(normalizedEmail);

    if (user?.isActive) {
      const rawToken = generateOpaqueToken();
      const tokenHash = hashToken(rawToken);
      const expiresAt = addDuration(new Date(), PASSWORD_RESET_EXPIRY);

      await this.passwordResetTokenRepository.createToken(
        user.id,
        tokenHash,
        expiresAt,
      );

      // The link opens the app this person signs in to.
      const appBaseUrl =
        user.role === UserRole.SUPER_ADMIN
          ? (this.configService.get<string>('app.adminAppUrl') ?? 'http://localhost:3102')
          : (this.configService.get<string>('app.restaurantAppUrl') ?? 'http://localhost:3101');
      const resetLink = `${appBaseUrl}/reset-password?token=${rawToken}`;

      await this.notificationsService.sendPasswordResetEmail(
        user.email,
        resetLink,
      );

      await this.auditService.logPasswordResetRequested({
        userId: user.id,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
    }

    return { message: FORGOT_PASSWORD_GENERIC_MESSAGE };
  }

  async resetPassword(
    token: string,
    newPassword: string,
    context: LoginContext = {},
  ): Promise<{ message: string }> {
    const tokenHash = hashToken(token);
    const stored =
      await this.passwordResetTokenRepository.findByTokenHashAny(tokenHash);

    if (!stored || stored.usedAt !== null || stored.expiresAt <= new Date()) {
      throw new UnprocessableEntityException({
        code: ErrorCode.RESET_TOKEN_INVALID,
        message: INVALID_RESET_TOKEN_MESSAGE,
      });
    }

    const user = await this.usersRepository.findById(stored.userId);
    if (!user?.isActive) {
      throw new UnprocessableEntityException({
        code: ErrorCode.RESET_TOKEN_INVALID,
        message: INVALID_RESET_TOKEN_MESSAGE,
      });
    }

    const passwordHash = await hashPassword(newPassword);
    await this.usersRepository.updatePassword(user.id, passwordHash);
    await this.passwordResetTokenRepository.markAsUsed(stored.id);
    await this.refreshTokenRepository.revokeAllForUser(user.id);

    await this.auditService.logPasswordResetCompleted({
      userId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return { message: 'Password reset successfully' };
  }

  /** Signs out every other device: whoever knew the old password loses access. */
  async changePassword(
    jwtUser: JwtPayload,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    const user = await this.usersRepository.findById(jwtUser.sub);
    if (!user || !(await comparePassword(currentPassword, user.passwordHash))) {
      throw new UnprocessableEntityException({
        code: ErrorCode.INVALID_CREDENTIALS,
        message: 'Your current password is not correct',
      });
    }
    await this.usersRepository.updatePassword(user.id, await hashPassword(newPassword));
    await this.refreshTokenRepository.revokeAllForUser(user.id);
    await this.auditService.record({
      userId: user.id,
      restaurantId: jwtUser.restaurantId,
      action: 'auth.password_changed',
      entityType: 'user',
      entityId: user.id,
    });
    return { message: 'Password changed' };
  }

  /**
   * Returns the authenticated user's profile. Tenant context (restaurantId) comes
   * from the validated JWT — never from client-supplied input.
   */
  async getMe(jwtUser: JwtPayload): Promise<MeResponse> {
    const user = await this.usersService.findById(jwtUser.sub);

    if (!user) {
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_INVALID,
        message: 'Invalid access token',
      });
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        role: jwtUser.role,
        restaurantId: jwtUser.restaurantId,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    };
  }

  private async createRefreshTokenRecord(userId: string): Promise<string> {
    const rawToken = generateOpaqueToken();
    const tokenHash = hashToken(rawToken);
    const refreshExpiry =
      this.configService.get<string>('jwt.refreshExpiry') ?? '7d';
    const expiresAt = addDuration(new Date(), refreshExpiry);

    await this.refreshTokenRepository.createToken(userId, tokenHash, expiresAt);

    return rawToken;
  }

  /**
   * restaurantId is resolved from restaurant_staff at login — never from client input.
   */
  private async resolveRestaurantId(user: User): Promise<string | null> {
    if (user.role === UserRole.SUPER_ADMIN) {
      return null;
    }

    const membership = await this.prisma.restaurantStaff.findFirst({
      where: {
        userId: user.id,
        isActive: true,
      },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });

    return membership?.restaurantId ?? null;
  }

  private toLoginUser(
    user: User,
    restaurantId: string | null,
  ): LoginUserResponse {
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      restaurantId,
      firstName: user.firstName,
      lastName: user.lastName,
    };
  }
}

import { Injectable } from '@nestjs/common';
import { AuditLogInput, AuditRepository } from './audit.repository';

export interface AuthAuditContext {
  userId?: string;
  restaurantId?: string | null;
  email?: string;
  ipAddress?: string;
  userAgent?: string;
  reason?: string;
  requiredRoles?: string[];
  actualRole?: string;
  attemptedRestaurantId?: string;
  action?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly auditRepository: AuditRepository) {}

  /** Records a change made from a dashboard. */
  async record(input: AuditLogInput): Promise<void> {
    await this.auditRepository.createLog(input);
  }

  async logLoginSuccess(context: AuthAuditContext): Promise<void> {
    await this.auditRepository.createLog({
      userId: context.userId,
      restaurantId: context.restaurantId,
      action: 'auth.login.success',
      entityType: 'user',
      entityId: context.userId,
      newValue: {
        email: context.email,
      },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  async logLoginFailure(context: AuthAuditContext): Promise<void> {
    await this.auditRepository.createLog({
      userId: context.userId,
      restaurantId: context.restaurantId,
      action: 'auth.login.failure',
      entityType: 'user',
      entityId: context.userId,
      newValue: {
        email: context.email,
        reason: context.reason ?? 'invalid_credentials',
      },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  async logRefreshTokenRotation(context: AuthAuditContext): Promise<void> {
    await this.auditRepository.createLog({
      userId: context.userId,
      restaurantId: context.restaurantId,
      action: 'auth.refresh.rotation',
      entityType: 'user',
      entityId: context.userId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  async logRefreshTokenReuse(context: AuthAuditContext): Promise<void> {
    await this.auditRepository.createLog({
      userId: context.userId,
      restaurantId: context.restaurantId,
      action: 'auth.refresh.token_reuse',
      entityType: 'user',
      entityId: context.userId,
      newValue: {
        reason: 'revoked_refresh_token_presented',
      },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  async logLogout(context: AuthAuditContext): Promise<void> {
    await this.auditRepository.createLog({
      userId: context.userId,
      restaurantId: context.restaurantId,
      action: 'auth.logout',
      entityType: 'user',
      entityId: context.userId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  async logAuthorizationDenied(context: AuthAuditContext): Promise<void> {
    await this.auditRepository.createLog({
      userId: context.userId,
      restaurantId: context.restaurantId,
      action: 'authz.role_denied',
      entityType: 'user',
      entityId: context.userId,
      newValue: {
        reason: context.reason ?? 'insufficient_role',
        requiredRoles: context.requiredRoles,
        actualRole: context.actualRole,
      },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  async logTenantMismatch(context: AuthAuditContext): Promise<void> {
    await this.auditRepository.createLog({
      userId: context.userId,
      restaurantId: context.restaurantId,
      action: 'authz.tenant_mismatch',
      entityType: 'restaurant',
      entityId: context.attemptedRestaurantId,
      newValue: {
        attemptedRestaurantId: context.attemptedRestaurantId,
        userRestaurantId: context.restaurantId,
      },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  async logSuperAdminRestaurantAccess(context: AuthAuditContext): Promise<void> {
    await this.auditRepository.createLog({
      userId: context.userId,
      restaurantId: context.restaurantId,
      action: 'auth.super_admin.restaurant_access',
      entityType: 'restaurant',
      entityId: context.restaurantId,
      newValue: {
        action: context.action,
      },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  async logPasswordResetRequested(context: AuthAuditContext): Promise<void> {
    await this.auditRepository.createLog({
      userId: context.userId,
      restaurantId: context.restaurantId,
      action: 'auth.password_reset.requested',
      entityType: 'user',
      entityId: context.userId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  async logPasswordResetCompleted(context: AuthAuditContext): Promise<void> {
    await this.auditRepository.createLog({
      userId: context.userId,
      restaurantId: context.restaurantId,
      action: 'auth.password_reset.completed',
      entityType: 'user',
      entityId: context.userId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  async logQrChange(
    action: 'qr.regenerated' | 'qr.revoked',
    context: { restaurantId: string; userId: string; tableId: string },
  ): Promise<void> {
    await this.auditRepository.createLog({
      userId: context.userId,
      restaurantId: context.restaurantId,
      action,
      entityType: 'table',
      entityId: context.tableId,
    });
  }
}

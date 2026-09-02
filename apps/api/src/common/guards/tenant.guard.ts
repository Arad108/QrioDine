import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ErrorCode } from '../constants/error-codes';
import {
  AuthenticatedRequest,
  extractClientIp,
  extractClientRestaurantId,
  extractUserAgent,
  isSuperAdmin,
} from '../types/authenticated-request.types';
import { AuditService } from '../../modules/audit/audit.service';

const TENANT_MISMATCH_MESSAGE = 'Tenant mismatch';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly auditService: AuditService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_INVALID,
        message: 'Invalid access token',
      });
    }

    const routeRestaurantId = request.params?.restaurantId;
    const clientRestaurantId = extractClientRestaurantId(request);

    if (isSuperAdmin(user.role)) {
      request.isSuperAdminBypass = true;
      request.tenantId = routeRestaurantId ?? null;

      if (routeRestaurantId) {
        await this.auditService.logSuperAdminRestaurantAccess({
          userId: user.sub,
          restaurantId: routeRestaurantId,
          ipAddress: extractClientIp(request),
          userAgent: extractUserAgent(request),
          action: `${request.method ?? 'UNKNOWN'} ${request.url ?? ''}`.trim(),
        });
      }

      return true;
    }

    const jwtTenantId = user.restaurantId;

    if (!jwtTenantId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'No restaurant context configured for this account',
      });
    }

    if (routeRestaurantId && routeRestaurantId !== jwtTenantId) {
      await this.logTenantMismatch(request, user, routeRestaurantId);
      throw new ForbiddenException({
        code: ErrorCode.TENANT_MISMATCH,
        message: TENANT_MISMATCH_MESSAGE,
      });
    }

    if (clientRestaurantId && clientRestaurantId !== jwtTenantId) {
      await this.logTenantMismatch(request, user, clientRestaurantId);
      throw new ForbiddenException({
        code: ErrorCode.TENANT_MISMATCH,
        message: TENANT_MISMATCH_MESSAGE,
      });
    }

    request.tenantId = jwtTenantId;
    return true;
  }

  private async logTenantMismatch(
    request: AuthenticatedRequest,
    user: { sub: string; role: UserRole; restaurantId: string | null },
    attemptedRestaurantId: string,
  ): Promise<void> {
    await this.auditService.logTenantMismatch({
      userId: user.sub,
      restaurantId: user.restaurantId,
      ipAddress: extractClientIp(request),
      userAgent: extractUserAgent(request),
      attemptedRestaurantId,
    });
  }
}

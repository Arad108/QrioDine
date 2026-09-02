import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { ErrorCode } from '../constants/error-codes';
import { ROLES_KEY } from '../decorators/roles.decorator';
import {
  AuthenticatedRequest,
  extractClientIp,
  extractUserAgent,
  isSuperAdmin,
} from '../types/authenticated-request.types';
import { AuditService } from '../../modules/audit/audit.service';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_INVALID,
        message: 'Invalid access token',
      });
    }

    if (isSuperAdmin(user.role)) {
      return true;
    }

    if (!requiredRoles.includes(user.role)) {
      await this.auditService.logAuthorizationDenied({
        userId: user.sub,
        restaurantId: user.restaurantId,
        ipAddress: extractClientIp(request),
        userAgent: extractUserAgent(request),
        reason: 'insufficient_role',
        requiredRoles,
        actualRole: user.role,
      });

      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Insufficient permissions',
      });
    }

    return true;
  }
}

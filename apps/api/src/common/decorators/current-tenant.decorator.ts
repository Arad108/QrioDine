import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { JwtPayload } from '../../modules/auth/auth.types';

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | null | undefined => {
    const request = ctx.switchToHttp().getRequest<{
      tenantId?: string | null;
      user?: JwtPayload;
    }>();

    if ('tenantId' in request) {
      return request.tenantId ?? null;
    }

    return request.user?.restaurantId;
  },
);

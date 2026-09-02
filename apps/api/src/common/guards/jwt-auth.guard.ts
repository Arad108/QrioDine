import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ErrorCode } from '../constants/error-codes';
import { JwtPayload } from '../../modules/auth/auth.types';

interface AuthenticatedRequest {
  user?: JwtPayload;
  tenantId?: string | null;
}

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = JwtPayload>(
    err: Error | null,
    user: TUser | false,
    info: { name?: string; message?: string } | undefined,
    context: ExecutionContext,
  ): TUser {
    if (err || !user) {
      if (info?.name === 'TokenExpiredError') {
        throw new UnauthorizedException({
          code: ErrorCode.TOKEN_EXPIRED,
          message: 'Access token expired',
        });
      }

      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_INVALID,
        message: 'Invalid access token',
      });
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const jwtUser = user as unknown as JwtPayload;
    request.user = jwtUser;
    request.tenantId = jwtUser.restaurantId;

    return user;
  }
}

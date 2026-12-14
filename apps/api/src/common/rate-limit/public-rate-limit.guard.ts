import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode } from '../constants/error-codes';
import {
  AuthenticatedRequest,
  extractClientIp,
} from '../types/authenticated-request.types';
import { PublicRateLimitService } from './public-rate-limit.service';

const PUBLIC_RATE_LIMIT_KEY = 'publicRateLimit';
const WINDOW_SECONDS = 60;

interface RateLimitRule {
  bucket: string;
  perMinute: number;
}

/** Requests allowed per minute per client IP — see API.md §7. */
export const PublicRateLimit = (bucket: string, perMinute: number) =>
  SetMetadata(PUBLIC_RATE_LIMIT_KEY, { bucket, perMinute } satisfies RateLimitRule);

@Injectable()
export class PublicRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limiter: PublicRateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.get<RateLimitRule | undefined>(
      PUBLIC_RATE_LIMIT_KEY,
      context.getHandler(),
    );
    if (!rule) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const client = extractClientIp(request) ?? 'unknown';
    if (await this.limiter.hit(rule.bucket, client, rule.perMinute, WINDOW_SECONDS)) {
      return true;
    }

    throw new HttpException(
      { code: ErrorCode.TOO_MANY_REQUESTS, message: 'Too many requests. Try again in a minute.' },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

import { UserRole } from '@prisma/client';
import { JwtPayload } from '../../modules/auth/auth.types';

export interface AuthenticatedRequest {
  user?: JwtPayload;
  tenantId?: string | null;
  isSuperAdminBypass?: boolean;
  ip?: string;
  url?: string;
  method?: string;
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
  headers?: Record<string, string | string[] | undefined>;
}

export function extractClientIp(
  request: Pick<AuthenticatedRequest, 'ip' | 'headers'>,
): string | undefined {
  const forwarded = request.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0]?.trim() ?? request.ip;
  }
  return request.ip;
}

export function extractUserAgent(
  request: Pick<AuthenticatedRequest, 'headers'>,
): string | undefined {
  const userAgentHeader = request.headers?.['user-agent'];
  return Array.isArray(userAgentHeader) ? userAgentHeader[0] : userAgentHeader;
}

export function extractClientRestaurantId(
  request: AuthenticatedRequest,
): string | undefined {
  const fromQuery = request.query?.restaurantId;
  if (typeof fromQuery === 'string' && fromQuery.length > 0) {
    return fromQuery;
  }

  const fromBody = request.body?.restaurantId;
  if (typeof fromBody === 'string' && fromBody.length > 0) {
    return fromBody;
  }

  const header = request.headers?.['x-restaurant-id'];
  if (typeof header === 'string' && header.length > 0) {
    return header;
  }

  return undefined;
}

export function isSuperAdmin(role: UserRole): boolean {
  return role === UserRole.SUPER_ADMIN;
}

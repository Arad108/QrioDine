import { UserRole } from '@prisma/client';

/** JWT access token payload per AUTH.md §3.3 */
export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  restaurantId: string | null;
  iat?: number;
  exp?: number;
}

/** Login response user — never includes passwordHash. */
export interface LoginUserResponse {
  id: string;
  email: string;
  role: UserRole;
  restaurantId: string | null;
  firstName: string | null;
  lastName: string | null;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: LoginUserResponse;
}

export interface LoginContext {
  ipAddress?: string;
  userAgent?: string;
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
}

export interface LogoutResult {
  message: string;
}

/** GET /auth/me — current profile + tenant context from validated JWT. */
export interface MeResponse {
  user: LoginUserResponse;
}

export const REFRESH_COOKIE_NAME = 'refresh_token';
/** Sent by the admin app, so admin and restaurant sign-ins can coexist on one host. */
export const ADMIN_REFRESH_COOKIE_NAME = 'admin_refresh_token';
export const PORTAL_HEADER = 'x-qriodine-portal';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';
export const REFRESH_COOKIE_MAX_AGE_SECONDS = 604800;

export const FORGOT_PASSWORD_GENERIC_MESSAGE =
  'If an account exists with this email, a password reset link has been sent.';

export const PASSWORD_RESET_EXPIRY = '1h';

export const INVALID_RESET_TOKEN_MESSAGE = 'Invalid or expired reset token';

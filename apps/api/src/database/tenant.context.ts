import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ErrorCode } from '../common/constants/error-codes';
import { JwtPayload } from '../modules/auth/auth.types';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Excludes soft-deleted rows when merged into scoped query `where` clauses. */
export const ACTIVE_RECORD_FILTER = { deletedAt: null } as const;

/**
 * Opaque marker for explicit SUPER_ADMIN platform-wide database access.
 * Must be created via {@link createPlatformAccessContext} — never constructed ad hoc.
 */
export interface PlatformAccessContext {
  readonly _brand: 'PlatformAccessContext';
  readonly userId: string;
  readonly role: typeof UserRole.SUPER_ADMIN;
}

export function isValidTenantId(restaurantId: string): boolean {
  return UUID_REGEX.test(restaurantId);
}

/**
 * Validates trusted server-side tenant context before any scoped repository operation.
 */
export function assertTenantId(
  restaurantId: string | null | undefined,
): asserts restaurantId is string {
  if (restaurantId === null || restaurantId === undefined) {
    throw new BadRequestException({
      code: ErrorCode.TENANT_MISMATCH,
      message: 'Tenant context is required for this operation',
    });
  }

  if (typeof restaurantId !== 'string' || restaurantId.trim().length === 0) {
    throw new BadRequestException({
      code: ErrorCode.TENANT_MISMATCH,
      message: 'Invalid tenant identifier',
    });
  }

  if (!isValidTenantId(restaurantId)) {
    throw new BadRequestException({
      code: ErrorCode.TENANT_MISMATCH,
      message: 'Invalid tenant identifier format',
    });
  }
}

/**
 * Creates an auditable platform-wide access context after SUPER_ADMIN authorization.
 * Call from admin services/controllers only — not from restaurant-context code.
 */
export function createPlatformAccessContext(
  user: Pick<JwtPayload, 'sub' | 'role'>,
): PlatformAccessContext {
  if (user.role !== UserRole.SUPER_ADMIN) {
    throw new ForbiddenException({
      code: ErrorCode.FORBIDDEN,
      message: 'Platform-wide database access requires SUPER_ADMIN role',
    });
  }

  return {
    _brand: 'PlatformAccessContext',
    userId: user.sub,
    role: UserRole.SUPER_ADMIN,
  };
}

export function assertPlatformAccess(
  context: PlatformAccessContext,
): asserts context is PlatformAccessContext {
  if (
    context?._brand !== 'PlatformAccessContext' ||
    context.role !== UserRole.SUPER_ADMIN
  ) {
    throw new ForbiddenException({
      code: ErrorCode.FORBIDDEN,
      message: 'Explicit platform access context is required for unscoped queries',
    });
  }
}

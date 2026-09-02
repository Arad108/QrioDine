import { SetMetadata } from '@nestjs/common';
import { UserRole } from '@prisma/client';

export const ROLES_KEY = 'roles';

/** Single source of truth for role values — aliases Prisma UserRole. */
export { UserRole as Role };

export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

import { applyDecorators, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { LicenceGuard } from '../guards/licence.guard';
import { RolesGuard } from '../guards/roles.guard';
import { TenantGuard } from '../guards/tenant.guard';
import { Roles } from './roles.decorator';

/**
 * Signed-in restaurant routes. Staff may use them unless a handler adds
 * {@link OwnerOnly}. The restaurant always comes from @CurrentTenant().
 */
export const RestaurantAccess = () =>
  restaurantRoute(UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF);

/** Signed-in restaurant routes that staff may not use at all. */
export const OwnerAccess = () => restaurantRoute(UserRole.RESTAURANT_OWNER);

/**
 * Narrows one handler of a {@link RestaurantAccess} controller to owners. Never put
 * both on the same target: the later one would replace the roles of the other.
 */
export const OwnerOnly = () => Roles(UserRole.RESTAURANT_OWNER);

/** Platform routes: SUPER_ADMIN only. */
export const PlatformAccess = () =>
  applyDecorators(UseGuards(JwtAuthGuard, RolesGuard), Roles(UserRole.SUPER_ADMIN));

function restaurantRoute(...roles: UserRole[]) {
  return applyDecorators(UseGuards(JwtAuthGuard, RolesGuard, TenantGuard, LicenceGuard), Roles(...roles));
}

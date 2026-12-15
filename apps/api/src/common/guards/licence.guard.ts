import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ErrorCode } from '../constants/error-codes';
import { AuthenticatedRequest } from '../types/authenticated-request.types';
import { forbidden } from '../utils/errors.util';
import { hashToken } from '../utils/hash.util';
import { LICENCE_COLUMNS, licenceState } from '../utils/licence.util';

export const DEVICE_COOKIE = 'qriodine_device';

/**
 * The restaurant software works only on a computer or phone that was unlocked with one of the
 * restaurant's licence keys, and only while the licence runs. Runs after TenantGuard.
 */
@Injectable()
export class LicenceGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest & { cookies?: Record<string, string | undefined> }>();
    if (request.isSuperAdminBypass) return true;

    const token = request.cookies?.[DEVICE_COOKIE];
    const device = token
      ? await this.prisma.licensedDevice.findUnique({
          where: { tokenHash: hashToken(token) },
          include: {
            restaurant: {
              select: {
                name: true,
                isActive: true,
                deletedAt: true,
                subscriptions: {
                  orderBy: { createdAt: 'desc' },
                  take: 1,
                  select: LICENCE_COLUMNS,
                },
              },
            },
          },
        })
      : null;
    if (!device || device.removedAt) {
      throw forbidden(ErrorCode.LICENCE_REQUIRED, 'Enter your QrioDine licence key to use this computer');
    }
    const { restaurant } = device;
    if (device.restaurantId !== request.tenantId) {
      throw forbidden(
        ErrorCode.LICENCE_OTHER_RESTAURANT,
        `This computer is licensed to ${restaurant.name}. Sign in with one of its accounts.`,
      );
    }
    if (licenceState(restaurant, restaurant.subscriptions[0]) !== 'ok') {
      throw forbidden(ErrorCode.LICENCE_ENDED, 'Your QrioDine licence has ended');
    }
    return true;
  }
}

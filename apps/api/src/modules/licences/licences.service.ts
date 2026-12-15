import { Injectable } from '@nestjs/common';
import { AccessKeyStatus } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { forbidden, unprocessable } from '../../common/utils/errors.util';
import { generateOpaqueToken, hashToken } from '../../common/utils/hash.util';
import { endOfTerm, LICENCE_COLUMNS, licenceState } from '../../common/utils/licence.util';
import { BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { normalizeAccessKey } from '../subscriptions/access-key.util';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

const LICENSED_RESTAURANT = {
  select: {
    id: true,
    name: true,
    isActive: true,
    deletedAt: true,
    subscriptions: {
      orderBy: { createdAt: 'desc' as const },
      take: 1,
      select: LICENCE_COLUMNS,
    },
  },
};

/** Unlocking the restaurant software on a computer or phone, before anybody signs in. */
@Injectable()
export class LicencesService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly subscriptions: SubscriptionsService,
    private readonly audit: AuditService,
  ) {
    super(prisma);
  }

  /** What this device may do. The secret cookie is all it has to show. */
  async status(token: string | undefined) {
    const device = token ? await this.findDevice(token) : null;
    if (!device) return { state: 'none' as const, restaurant: null, endsAt: null };
    await this.prisma.licensedDevice.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date() },
    });
    const { restaurant } = device;
    const subscription = restaurant.subscriptions[0];
    return {
      state: licenceState(restaurant, subscription),
      restaurant: restaurant.name,
      endsAt: subscription ? endOfTerm(subscription) : null,
    };
  }

  /**
   * A new key adds its days and unlocks this device. A key already in use unlocks further devices
   * of the same restaurant, up to the number it was sold for. Returns the device's new secret, or
   * null when the device was already unlocked.
   */
  async activate(rawKey: string, deviceName: string, token: string | undefined): Promise<string | null> {
    const key = await this.prisma.accessKey.findUnique({
      where: { keyHash: hashToken(normalizeAccessKey(rawKey)) },
      include: { restaurant: LICENSED_RESTAURANT },
    });
    const isUsable =
      key?.status === AccessKeyStatus.USED ||
      (key?.status === AccessKeyStatus.ACTIVE && !(key.expiresAt && key.expiresAt <= new Date()));
    if (!key || !isUsable) {
      throw unprocessable(ErrorCode.VALIDATION_ERROR, 'This licence key is not valid. Check it and try again.');
    }
    const { restaurant, restaurantId } = key;
    const before = licenceState(restaurant, restaurant.subscriptions[0]);
    if (before === 'suspended') {
      throw forbidden(ErrorCode.RESTAURANT_INACTIVE, 'This licence is paused. Please contact QrioDine.');
    }
    if (before === 'ended' && key.status === AccessKeyStatus.USED) {
      throw forbidden(ErrorCode.LICENCE_ENDED, 'This licence has ended. Ask QrioDine for a new key.');
    }

    const known = token ? await this.findDevice(token) : null;
    const isKnown = known?.restaurantId === restaurantId;
    const secret = isKnown ? null : generateOpaqueToken();
    await this.prisma.$transaction(async (tx) => {
      if (secret) {
        // One at a time per restaurant, so two computers cannot both take the last place.
        await tx.$queryRaw`SELECT id FROM restaurants WHERE id = ${restaurantId}::uuid FOR UPDATE`;
        const inUse = await tx.licensedDevice.count({
          where: this.buildTenantWhere(restaurantId, { removedAt: null }),
        });
        if (inUse >= key.maxDevices) {
          throw forbidden(
            ErrorCode.PLAN_LIMIT_REACHED,
            `All places on this licence are in use (${key.maxDevices}). Ask QrioDine to remove an old device.`,
          );
        }
        await tx.licensedDevice.create({
          data: { restaurantId, name: deviceName, tokenHash: hashToken(secret) },
        });
      }
      if (key.status === AccessKeyStatus.ACTIVE) await this.subscriptions.useKey(tx, restaurantId, rawKey);
    });
    if (secret) {
      await this.audit.record({
        restaurantId,
        action: 'licence.device_activated',
        newValue: { device: deviceName, key: key.keyDisplay },
      });
    }
    return secret;
  }

  private async findDevice(token: string) {
    const device = await this.prisma.licensedDevice.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { restaurant: LICENSED_RESTAURANT },
    });
    return device && !device.removedAt ? device : null;
  }
}

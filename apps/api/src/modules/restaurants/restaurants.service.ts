import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RestaurantSettings } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { unprocessable } from '../../common/utils/errors.util';
import { encryptSecret } from '../../common/utils/secret-box.util';
import { assertTenantId, BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { UpdateRestaurantDto, UpdateSettingsDto } from './dto/restaurant.dto';

@Injectable()
export class RestaurantsService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly subscriptions: SubscriptionsService,
    private readonly config: ConfigService,
  ) {
    super(prisma);
  }

  async get(restaurantId: string) {
    assertTenantId(restaurantId);
    const [restaurant, subscription] = await Promise.all([
      this.prisma.restaurant.findUniqueOrThrow({
        where: { id: restaurantId },
        include: { settings: true },
      }),
      this.subscriptions.current(restaurantId),
    ]);
    const { settings, ...profile } = restaurant;
    return {
      ...profile,
      settings: settings ? this.toSettings(settings) : null,
      subscription: subscription && {
        status: subscription.status,
        trialEndsAt: subscription.trialEndsAt,
        currentPeriodEnd: subscription.currentPeriodEnd,
        plan: subscription.plan,
      },
    };
  }

  async update(restaurantId: string, dto: UpdateRestaurantDto) {
    assertTenantId(restaurantId);
    await this.prisma.restaurant.update({ where: { id: restaurantId }, data: { ...dto } });
    return this.get(restaurantId);
  }

  async updateSettings(restaurantId: string, userId: string, dto: UpdateSettingsDto) {
    assertTenantId(restaurantId);
    const { razorpayKeySecret, gstPercentage, ...plain } = dto;
    const half = gstPercentage === undefined ? undefined : Number(gstPercentage) / 2;
    const data = {
      ...plain,
      gstPercentage,
      cgstPercentage: half,
      sgstPercentage: half,
      // Removing the key ID turns online payment off, so its secret goes too.
      ...(plain.razorpayKeyId === null ? { razorpayKeySecretEncrypted: null } : {}),
      ...(razorpayKeySecret ? { razorpayKeySecretEncrypted: this.seal(razorpayKeySecret) } : {}),
    };
    await this.prisma.restaurantSettings.upsert({
      where: { restaurantId },
      update: data,
      create: { restaurantId, ...data },
    });
    await this.audit.record({
      restaurantId,
      userId,
      action: 'settings.updated',
      newValue: { fields: Object.keys(dto) },
    });
    return this.get(restaurantId);
  }

  private seal(secret: string): string {
    const key = this.config.get<string>('app.encryptionKey');
    if (!key) {
      throw unprocessable(
        ErrorCode.FEATURE_NOT_AVAILABLE,
        'Online payments are not set up on this server yet (ENCRYPTION_KEY is missing)',
      );
    }
    return encryptSecret(secret, key);
  }

  private toSettings({ razorpayKeySecretEncrypted, ...settings }: RestaurantSettings) {
    return {
      ...settings,
      gstPercentage: settings.gstPercentage.toString(),
      hasRazorpaySecret: razorpayKeySecretEncrypted !== null,
    };
  }
}

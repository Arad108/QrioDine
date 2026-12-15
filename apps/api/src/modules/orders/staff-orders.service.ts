import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ErrorCode } from '../../common/constants/error-codes';
import { notFound } from '../../common/utils/errors.util';
import { ACTIVE_RECORD_FILTER, BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { BLOCKED_SUBSCRIPTIONS } from '../qr-codes/qr-codes.service';
import { PlaceOrderDto, QuoteDto } from './cart.dto';
import { OrderPlacementService } from './order-placement.service';
import { RestaurantOrder } from './order.mapper';
import { OrdersService } from './orders.service';

/**
 * Staff ordering for a guest who cannot or does not want to use the QR code. It works even
 * when guest ordering is off, and never insists on a phone number.
 */
@Injectable()
export class StaffOrdersService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly placement: OrderPlacementService,
    private readonly orders: OrdersService,
  ) {
    super(prisma);
  }

  async quote(restaurantId: string, tableId: string, dto: QuoteDto) {
    return this.placement.quote(await this.servingRestaurant(restaurantId, tableId), dto);
  }

  async place(
    restaurantId: string,
    tableId: string,
    userId: string,
    dto: PlaceOrderDto,
  ): Promise<RestaurantOrder> {
    const restaurant = await this.servingRestaurant(restaurantId, tableId);
    const repeat = await this.placement.findRepeat(dto.idempotencyKey, tableId);
    const orderId =
      repeat?.id ??
      (await this.placement.place(
        {
          restaurant,
          tableId,
          qrCodeId: null,
          placedById: userId,
          accepted: true, // a member of staff has already agreed to it
          requirePhone: false,
        },
        dto,
      ));
    return this.orders.get(restaurantId, orderId);
  }

  private async servingRestaurant(restaurantId: string, tableId: string) {
    const [restaurant, table] = await Promise.all([
      this.prisma.restaurant.findUniqueOrThrow({
        where: { id: restaurantId },
        include: { settings: true, subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 } },
      }),
      this.prisma.restaurantTable.findFirst({
        where: this.buildTenantWhere(restaurantId, {
          id: tableId,
          isActive: true,
          ...ACTIVE_RECORD_FILTER,
        }),
      }),
    ]);
    if (!table) throw notFound('Table');
    const subscription = restaurant.subscriptions[0]?.status;
    if (!restaurant.isActive || (subscription && BLOCKED_SUBSCRIPTIONS.includes(subscription))) {
      throw new ServiceUnavailableException({
        code: ErrorCode.RESTAURANT_INACTIVE,
        message: 'Your QrioDine plan is not active, so new orders are off',
      });
    }
    return restaurant;
  }
}

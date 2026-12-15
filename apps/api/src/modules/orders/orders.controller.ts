import {
  Body,
  Controller,
  Get,
  HttpCode,
  MessageEvent,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import { interval, map, merge, Observable, takeUntil, timer } from 'rxjs';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { OwnerOnly, RestaurantAccess } from '../../common/decorators/restaurant-access.decorator';
import { assertTenantId } from '../../database/base.repository';
import { RedeemDto } from '../loyalty/loyalty.dto';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { PaymentsService } from '../payments/payments.service';
import { OrderEventsService } from '../realtime/order-events.service';
import { PlaceOrderDto, QuoteDto } from './cart.dto';
import { MarkPaidDto, OrderHistoryDto, SetStatusDto } from './orders.dto';
import { OrdersService } from './orders.service';
import { StaffOrdersService } from './staff-orders.service';

const PING_MS = 25_000;
/** Shorter than a sign-in lasts, so a removed account cannot keep listening. */
const MAX_STREAM_MS = 10 * 60 * 1000;

@Controller('restaurants/me')
@RestaurantAccess()
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly staffOrders: StaffOrdersService,
    private readonly payments: PaymentsService,
    private readonly loyalty: LoyaltyService,
    private readonly events: OrderEventsService,
  ) {}

  @Get('orders')
  history(@CurrentTenant() restaurantId: string, @Query() query: OrderHistoryDto) {
    return this.orders.history(restaurantId, query);
  }

  @Get('orders/live')
  live(@CurrentTenant() restaurantId: string) {
    return this.orders.live(restaurantId);
  }

  /** Says only that an order changed. The dashboard reconnects whenever the stream ends. */
  @Sse('orders/stream')
  stream(@CurrentTenant() restaurantId: string): Observable<MessageEvent> {
    assertTenantId(restaurantId);
    return merge(
      this.events
        .stream(restaurantId)
        .pipe(map(({ type, orderId }): MessageEvent => ({ type, data: { orderId } }))),
      interval(PING_MS).pipe(map((): MessageEvent => ({ type: 'ping', data: {} }))),
    ).pipe(takeUntil(timer(MAX_STREAM_MS)));
  }

  @Get('orders/:orderId')
  get(@CurrentTenant() restaurantId: string, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.orders.get(restaurantId, orderId);
  }

  @Post('tables/:tableId/quote')
  @HttpCode(200)
  quote(
    @CurrentTenant() restaurantId: string,
    @Param('tableId', ParseUUIDPipe) tableId: string,
    @Body() dto: QuoteDto,
  ) {
    return this.staffOrders.quote(restaurantId, tableId, dto);
  }

  @Post('tables/:tableId/orders')
  place(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('tableId', ParseUUIDPipe) tableId: string,
    @Body() dto: PlaceOrderDto,
  ) {
    return this.staffOrders.place(restaurantId, tableId, user.sub, dto);
  }

  @Patch('orders/:orderId/status')
  setStatus(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: SetStatusDto,
  ) {
    return this.orders.setStatus(restaurantId, orderId, user, dto.status, dto.reason ?? null);
  }

  @Post('orders/:orderId/payment')
  @HttpCode(200)
  async markPaid(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: MarkPaidDto,
  ) {
    await this.payments.markPaid(restaurantId, orderId, user.sub, dto.method);
    return this.orders.get(restaurantId, orderId);
  }

  @Post('orders/:orderId/check-payment')
  @HttpCode(200)
  async checkPayment(
    @CurrentTenant() restaurantId: string,
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ) {
    assertTenantId(restaurantId);
    await this.payments.checkOnline(orderId, restaurantId);
    return this.orders.get(restaurantId, orderId);
  }

  @Post('orders/:orderId/refund')
  @HttpCode(200)
  @OwnerOnly()
  async refund(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ) {
    await this.payments.refund(restaurantId, orderId, user.sub);
    return this.orders.get(restaurantId, orderId);
  }

  @Post('orders/:orderId/reward')
  @HttpCode(200)
  async redeem(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: RedeemDto,
  ) {
    await this.loyalty.redeem(restaurantId, orderId, dto.rewardId, user.sub);
    await this.events.emit(restaurantId, { type: 'order.updated', orderId });
    return this.orders.get(restaurantId, orderId);
  }

  @Get('feedback')
  @OwnerOnly()
  feedback(@CurrentTenant() restaurantId: string) {
    return this.orders.feedback(restaurantId);
  }
}

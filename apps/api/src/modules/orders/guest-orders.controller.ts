import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  PublicRateLimit,
  PublicRateLimitGuard,
} from '../../common/rate-limit/public-rate-limit.guard';
import { PaymentsService } from '../payments/payments.service';
import { PlaceOrderDto, QuoteDto } from './cart.dto';
import { GuestOrdersService } from './guest-orders.service';
import { FeedbackDto } from './orders.dto';

/**
 * Guest ordering, without sign-in. Limits are per network address, and a whole dining
 * room usually shares one, so they leave room for a full house.
 */
@Controller('public')
@UseGuards(PublicRateLimitGuard)
export class GuestOrdersController {
  constructor(
    private readonly orders: GuestOrdersService,
    private readonly payments: PaymentsService,
  ) {}

  @Post('qr/:token/quote')
  @HttpCode(200)
  @PublicRateLimit('quote', 300)
  quote(@Param('token') token: string, @Body() dto: QuoteDto) {
    return this.orders.quote(token, dto);
  }

  @Post('qr/:token/orders')
  @PublicRateLimit('order', 40)
  place(@Param('token') token: string, @Body() dto: PlaceOrderDto) {
    return this.orders.place(token, dto);
  }

  @Get('orders/:orderId')
  @PublicRateLimit('order-status', 900)
  @Header('Cache-Control', 'no-store')
  get(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.orders.get(orderId);
  }

  @Post('orders/:orderId/feedback')
  @HttpCode(204)
  @PublicRateLimit('feedback', 60)
  feedback(@Param('orderId', ParseUUIDPipe) orderId: string, @Body() dto: FeedbackDto) {
    return this.orders.leaveFeedback(orderId, dto.rating, dto.comment ?? null);
  }

  @Post('orders/:orderId/pay')
  @HttpCode(200)
  @PublicRateLimit('pay', 60)
  pay(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.payments.startOnline(orderId);
  }

  @Post('orders/:orderId/pay/check')
  @HttpCode(200)
  @PublicRateLimit('pay-check', 120)
  checkPayment(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.payments.checkOnline(orderId);
  }
}

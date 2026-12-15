import { Module } from '@nestjs/common';
import { GuardsModule } from '../../common/guards/guards.module';
import { AuditModule } from '../audit/audit.module';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { OffersModule } from '../offers/offers.module';
import { PaymentsModule } from '../payments/payments.module';
import { QrCodesModule } from '../qr-codes/qr-codes.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { GuestOrdersController } from './guest-orders.controller';
import { GuestOrdersService } from './guest-orders.service';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { PricingService } from './pricing.service';

@Module({
  imports: [
    AuditModule,
    GuardsModule,
    LoyaltyModule,
    OffersModule,
    PaymentsModule,
    QrCodesModule,
    RealtimeModule,
  ],
  controllers: [OrdersController, GuestOrdersController],
  providers: [OrdersService, GuestOrdersService, PricingService],
})
export class OrdersModule {}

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
import { OrderPlacementService } from './order-placement.service';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { PricingService } from './pricing.service';
import { StaffOrdersService } from './staff-orders.service';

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
  providers: [
    OrdersService,
    GuestOrdersService,
    StaffOrdersService,
    OrderPlacementService,
    PricingService,
  ],
})
export class OrdersModule {}

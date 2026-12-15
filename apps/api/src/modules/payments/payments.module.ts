import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { PaymentsService } from './payments.service';
import { RazorpayClient } from './razorpay.client';

/** Routes are with the orders they belong to: see OrdersModule. */
@Module({
  imports: [AuditModule, LoyaltyModule, RealtimeModule, SubscriptionsModule],
  providers: [PaymentsService, RazorpayClient],
  exports: [PaymentsService],
})
export class PaymentsModule {}

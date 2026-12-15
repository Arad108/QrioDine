import { Module } from '@nestjs/common';
import { GuardsModule } from '../../common/guards/guards.module';
import { AuditModule } from '../audit/audit.module';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [AuditModule, GuardsModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}

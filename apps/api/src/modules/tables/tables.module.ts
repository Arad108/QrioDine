import { Module } from '@nestjs/common';
import { GuardsModule } from '../../common/guards/guards.module';
import { AuditModule } from '../audit/audit.module';
import { QrCodesModule } from '../qr-codes/qr-codes.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { TablesController } from './tables.controller';
import { TablesService } from './tables.service';

@Module({
  imports: [AuditModule, GuardsModule, QrCodesModule, SubscriptionsModule],
  controllers: [TablesController],
  providers: [TablesService],
})
export class TablesModule {}

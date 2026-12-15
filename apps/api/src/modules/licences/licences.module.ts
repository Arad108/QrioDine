import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { QrCodesModule } from '../qr-codes/qr-codes.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { LicencesController } from './licences.controller';
import { LicencesService } from './licences.service';

@Module({
  imports: [AuditModule, QrCodesModule, SubscriptionsModule],
  controllers: [LicencesController],
  providers: [LicencesService],
})
export class LicencesModule {}

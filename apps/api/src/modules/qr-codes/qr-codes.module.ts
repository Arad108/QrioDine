import { Module } from '@nestjs/common';
import { GuardsModule } from '../../common/guards/guards.module';
import { PublicRateLimitService } from '../../common/rate-limit/public-rate-limit.service';
import { AuditModule } from '../audit/audit.module';
import { MenuModule } from '../menu/menu.module';
import { PublicQrController } from './public-qr.controller';
import { QrCodesRepository } from './qr-codes.repository';
import { QrCodesService } from './qr-codes.service';
import { TableQrController } from './table-qr.controller';

@Module({
  imports: [AuditModule, GuardsModule, MenuModule],
  controllers: [PublicQrController, TableQrController],
  providers: [QrCodesRepository, QrCodesService, PublicRateLimitService],
  exports: [QrCodesService, PublicRateLimitService],
})
export class QrCodesModule {}

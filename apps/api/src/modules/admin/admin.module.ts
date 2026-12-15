import { Module } from '@nestjs/common';
import { GuardsModule } from '../../common/guards/guards.module';
import { AuditModule } from '../audit/audit.module';
import { QrCodesModule } from '../qr-codes/qr-codes.module';
import { StaffModule } from '../staff/staff.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [AuditModule, GuardsModule, QrCodesModule, StaffModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}

import { Module } from '@nestjs/common';
import { GuardsModule } from '../../common/guards/guards.module';
import { AuditModule } from '../audit/audit.module';
import { StaffModule } from '../staff/staff.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [AuditModule, GuardsModule, StaffModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}

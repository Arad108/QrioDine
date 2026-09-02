import { Module } from '@nestjs/common';
import { AuditModule } from '../../modules/audit/audit.module';
import { RolesGuard } from './roles.guard';
import { TenantGuard } from './tenant.guard';

@Module({
  imports: [AuditModule],
  providers: [RolesGuard, TenantGuard],
  exports: [RolesGuard, TenantGuard],
})
export class GuardsModule {}

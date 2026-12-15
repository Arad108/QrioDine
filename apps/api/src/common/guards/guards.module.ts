import { Module } from '@nestjs/common';
import { AuditModule } from '../../modules/audit/audit.module';
import { LicenceGuard } from './licence.guard';
import { RolesGuard } from './roles.guard';
import { TenantGuard } from './tenant.guard';

@Module({
  imports: [AuditModule],
  providers: [LicenceGuard, RolesGuard, TenantGuard],
  exports: [LicenceGuard, RolesGuard, TenantGuard],
})
export class GuardsModule {}

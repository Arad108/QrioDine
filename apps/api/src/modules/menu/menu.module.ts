import { Module } from '@nestjs/common';
import { GuardsModule } from '../../common/guards/guards.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { MenuAdminService } from './menu-admin.service';
import { MenuController } from './menu.controller';
import { MenuRepository } from './menu.repository';
import { MenuService } from './menu.service';

@Module({
  imports: [GuardsModule, SubscriptionsModule],
  controllers: [MenuController],
  providers: [MenuRepository, MenuService, MenuAdminService],
  exports: [MenuService],
})
export class MenuModule {}

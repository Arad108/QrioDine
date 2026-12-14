import { Module } from '@nestjs/common';
import { MenuRepository } from './menu.repository';
import { MenuService } from './menu.service';

@Module({
  providers: [MenuRepository, MenuService],
  exports: [MenuService],
})
export class MenuModule {}

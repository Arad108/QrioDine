import { Module } from '@nestjs/common';
import { GuardsModule } from '../../common/guards/guards.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { OffersController } from './offers.controller';
import { OffersService } from './offers.service';

@Module({
  imports: [GuardsModule, SubscriptionsModule],
  controllers: [OffersController],
  providers: [OffersService],
  exports: [OffersService],
})
export class OffersModule {}

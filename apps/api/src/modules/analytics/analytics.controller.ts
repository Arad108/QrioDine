import { Controller, Get, Query } from '@nestjs/common';
import { Matches } from 'class-validator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { OwnerAccess } from '../../common/decorators/restaurant-access.decorator';
import { AnalyticsService } from './analytics.service';

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

class PeriodDto {
  @Matches(DATE)
  from!: string;

  @Matches(DATE)
  to!: string;
}

@Controller('restaurants/me/reports')
@OwnerAccess()
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get()
  report(@CurrentTenant() restaurantId: string, @Query() { from, to }: PeriodDto) {
    return this.analytics.report(restaurantId, from, to);
  }
}

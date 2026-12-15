import { Body, Controller, Delete, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { OwnerAccess } from '../../common/decorators/restaurant-access.decorator';
import { CreateTablesDto, UpdateTableDto } from './dto/tables.dto';
import { TablesService } from './tables.service';

/** Changing tables. Listing them and their QR codes is in TableQrController. */
@Controller('restaurants/me/tables')
@OwnerAccess()
export class TablesController {
  constructor(private readonly tables: TablesService) {}

  @Post()
  create(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateTablesDto,
  ) {
    return this.tables.create(restaurantId, user.sub, dto);
  }

  @Patch(':tableId')
  update(
    @CurrentTenant() restaurantId: string,
    @Param('tableId', ParseUUIDPipe) tableId: string,
    @Body() dto: UpdateTableDto,
  ) {
    return this.tables.update(restaurantId, tableId, dto);
  }

  @Delete(':tableId')
  @HttpCode(204)
  remove(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('tableId', ParseUUIDPipe) tableId: string,
  ) {
    return this.tables.remove(restaurantId, tableId, user.sub);
  }
}

import { Body, Controller, Post } from '@nestjs/common';
import { PingDto } from './dto/ping.dto';

/**
 * Validation smoke-test endpoint for SETUP-002 acceptance.
 * Removed or restricted in production hardening if needed.
 */
@Controller('ping')
export class PingController {
  @Post()
  ping(@Body() dto: PingDto) {
    return { echo: dto.message };
  }
}

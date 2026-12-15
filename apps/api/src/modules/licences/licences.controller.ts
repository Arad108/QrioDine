import { Body, Controller, Get, Header, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { DEVICE_COOKIE } from '../../common/guards/licence.guard';
import {
  PublicRateLimit,
  PublicRateLimitGuard,
} from '../../common/rate-limit/public-rate-limit.guard';
import { trimmed } from '../../common/utils/trim.util';
import { LicencesService } from './licences.service';

class ActivateDto {
  @IsString()
  @MinLength(10)
  @MaxLength(60)
  key!: string;

  /** Shown to the platform admin, for example "COUNTER-PC". */
  @Transform(({ value }) => trimmed(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  device!: string;
}

interface CookieRequest {
  cookies?: Record<string, string | undefined>;
}
interface CookieReply {
  setCookie(name: string, value: string, options: Record<string, unknown>): void;
}

/** The longest a browser keeps a cookie. Every start of the software renews it. */
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

/** Open without sign-in: the licence comes first. */
@Controller('licence')
@UseGuards(PublicRateLimitGuard)
export class LicencesController {
  constructor(
    private readonly licences: LicencesService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @PublicRateLimit('licence', 120)
  @Header('Cache-Control', 'no-store')
  async status(@Req() request: CookieRequest, @Res({ passthrough: true }) reply: CookieReply) {
    const token = request.cookies?.[DEVICE_COOKIE];
    const status = await this.licences.status(token);
    if (token && status.state !== 'none') this.remember(reply, token);
    return status;
  }

  @Post('activate')
  @HttpCode(200)
  @PublicRateLimit('licence-activate', 10)
  async activate(
    @Req() request: CookieRequest,
    @Res({ passthrough: true }) reply: CookieReply,
    @Body() dto: ActivateDto,
  ) {
    const token = request.cookies?.[DEVICE_COOKIE];
    const secret = await this.licences.activate(dto.key, dto.device, token);
    if (secret) this.remember(reply, secret);
    return this.licences.status(secret ?? token);
  }

  private remember(reply: CookieReply, token: string): void {
    reply.setCookie(DEVICE_COOKIE, token, {
      httpOnly: true,
      secure: this.config.get<string>('app.nodeEnv') === 'production',
      sameSite: 'strict',
      path: '/api/v1',
      maxAge: MAX_AGE_SECONDS,
    });
  }
}

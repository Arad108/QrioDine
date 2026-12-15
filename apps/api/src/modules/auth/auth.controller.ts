import {
  Controller,
  Get,
  Post,
  Body,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '../../common/constants/error-codes';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { JwtPayload } from './auth.types';
import {
  ADMIN_REFRESH_COOKIE_NAME,
  PORTAL_HEADER,
  REFRESH_COOKIE_MAX_AGE_SECONDS,
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
} from './auth.types';
import { LoginRateLimitService } from './login-rate-limit.service';
import { ForgotPasswordRateLimitService } from './forgot-password-rate-limit.service';

interface AuthRequest {
  ip: string;
  headers: Record<string, string | string[] | undefined>;
  cookies?: Record<string, string | undefined>;
}

interface AuthReply {
  setCookie(
    name: string,
    value: string,
    options: Record<string, unknown>,
  ): void;
  clearCookie(name: string, options?: Record<string, unknown>): void;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly loginRateLimitService: LoginRateLimitService,
    private readonly forgotPasswordRateLimitService: ForgotPasswordRateLimitService,
    private readonly configService: ConfigService,
  ) {}

  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) reply: AuthReply,
  ) {
    const ipAddress = this.extractClientIp(request);
    const userAgent = this.extractUserAgent(request);

    const allowed = await this.loginRateLimitService.recordAttempt(ipAddress);
    if (!allowed) {
      throw new HttpException(
        {
          code: ErrorCode.TOO_MANY_REQUESTS,
          message: 'Too many login attempts. Please try again later.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const result = await this.authService.login(dto.email, dto.password, {
      ipAddress,
      userAgent,
    });

    this.setRefreshCookie(request, reply, result.refreshToken);

    return {
      accessToken: result.accessToken,
      user: result.user,
    };
  }

  @Post('refresh')
  async refresh(
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) reply: AuthReply,
  ) {
    const ipAddress = this.extractClientIp(request);
    const userAgent = this.extractUserAgent(request);
    const rawRefreshToken = request.cookies?.[this.cookieName(request)];

    const result = await this.authService.refresh(rawRefreshToken, {
      ipAddress,
      userAgent,
    });

    this.setRefreshCookie(request, reply, result.refreshToken);

    return {
      accessToken: result.accessToken,
    };
  }

  @Post('logout')
  async logout(
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) reply: AuthReply,
  ) {
    const ipAddress = this.extractClientIp(request);
    const userAgent = this.extractUserAgent(request);
    const rawRefreshToken = request.cookies?.[this.cookieName(request)];

    const result = await this.authService.logout(rawRefreshToken, {
      ipAddress,
      userAgent,
    });

    this.clearRefreshCookie(request, reply);

    return result;
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() request: AuthRequest,
  ) {
    const ipAddress = this.extractClientIp(request);
    const userAgent = this.extractUserAgent(request);

    const allowed =
      await this.forgotPasswordRateLimitService.recordAttempt(ipAddress);
    if (!allowed) {
      throw new HttpException(
        {
          code: ErrorCode.TOO_MANY_REQUESTS,
          message: 'Too many password reset requests. Please try again later.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return this.authService.forgotPassword(dto.email, {
      ipAddress,
      userAgent,
    });
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() request: AuthRequest,
  ) {
    const ipAddress = this.extractClientIp(request);
    const userAgent = this.extractUserAgent(request);

    return this.authService.resetPassword(dto.token, dto.newPassword, {
      ipAddress,
      userAgent,
    });
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMe(@CurrentUser() user: JwtPayload) {
    return this.authService.getMe(user);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  changePassword(@CurrentUser() user: JwtPayload, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user, dto.currentPassword, dto.newPassword);
  }

  private cookieName(request: AuthRequest): string {
    return request.headers[PORTAL_HEADER] === 'admin'
      ? ADMIN_REFRESH_COOKIE_NAME
      : REFRESH_COOKIE_NAME;
  }

  private setRefreshCookie(request: AuthRequest, reply: AuthReply, refreshToken: string): void {
    const isProduction =
      this.configService.get<string>('app.nodeEnv') === 'production';

    reply.setCookie(this.cookieName(request), refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
      maxAge: REFRESH_COOKIE_MAX_AGE_SECONDS,
    });
  }

  private clearRefreshCookie(request: AuthRequest, reply: AuthReply): void {
    const isProduction =
      this.configService.get<string>('app.nodeEnv') === 'production';

    reply.clearCookie(this.cookieName(request), {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
    });
  }

  private extractClientIp(request: AuthRequest): string {
    const forwarded = request.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length > 0) {
      return forwarded.split(',')[0]?.trim() ?? request.ip;
    }
    return request.ip;
  }

  private extractUserAgent(request: AuthRequest): string | undefined {
    const userAgentHeader = request.headers['user-agent'];
    return Array.isArray(userAgentHeader)
      ? userAgentHeader[0]
      : userAgentHeader;
  }
}

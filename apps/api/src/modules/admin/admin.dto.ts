import { AccessKeyType, AnalyticsLevel, SubscriptionStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { blankToNull, trimmed } from '../../common/utils/trim.util';
import { UpdateRestaurantDto } from '../restaurants/dto/restaurant.dto';
import { NewAccountDto } from '../staff/staff.dto';

const PRICE = /^\d{1,7}(\.\d{1,2})?$/;

export class CreateRestaurantDto {
  @Transform(({ value }) => trimmed(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @Transform(({ value }) => blankToNull(value))
  @IsString()
  @MaxLength(100)
  city?: string | null;

  @IsUUID()
  planId!: string;

  /** Makes Table 1 … Table N, each with its own QR. */
  @IsInt()
  @Min(0)
  @Max(200)
  tableCount!: number;

  @ValidateNested()
  @Type(() => NewAccountDto)
  owner!: NewAccountDto;
}

export class AdminUpdateRestaurantDto extends UpdateRestaurantDto {
  /** Off = guests see "not available right now". */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateSubscriptionDto {
  @IsOptional() @IsUUID() planId?: string;
  @IsOptional() @IsEnum(SubscriptionStatus) status?: SubscriptionStatus;
  @IsOptional() @IsDateString() trialEndsAt?: string | null;
  @IsOptional() @IsDateString() currentPeriodEnd?: string | null;
}

export class CreateAccessKeyDto {
  @IsEnum(AccessKeyType)
  type!: AccessKeyType;

  @IsInt()
  @Min(1)
  @Max(3660)
  durationDays!: number;

  /** Computers and phones the key may unlock. */
  @IsInt()
  @Min(1)
  @Max(500)
  maxDevices: number = 5;

  @IsOptional()
  @Transform(({ value }) => blankToNull(value))
  @IsString()
  @MaxLength(300)
  notes?: string | null;
}

export class SavePlanDto {
  @Transform(({ value }) => trimmed(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @Transform(({ value }) => blankToNull(value))
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @Matches(PRICE, { message: 'Enter a price such as 999' })
  monthlyPrice!: string;

  @IsInt() @Min(0) @Max(365) trialDays!: number;
  @IsInt() @Min(1) @Max(10_000) maxTables!: number;
  @IsInt() @Min(0) @Max(10_000) maxStaffAccounts!: number;
  @IsInt() @Min(1) @Max(100_000) maxMenuItems!: number;
  @IsBoolean() loyaltyEnabled!: boolean;
  @IsBoolean() couponsEnabled!: boolean;
  @IsBoolean() onlinePaymentEnabled!: boolean;
  @IsOptional() @IsEnum(AnalyticsLevel) analyticsLevel?: AnalyticsLevel;
  @IsBoolean() isActive!: boolean;
}

export class SearchDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class ActivityDto {
  @IsOptional()
  @IsUUID()
  restaurantId?: string;
}

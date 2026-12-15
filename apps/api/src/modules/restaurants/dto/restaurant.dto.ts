import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { blankToNull, trimmed } from '../../../common/utils/trim.util';

const BlankToNull = () => Transform(({ value }) => blankToNull(value));

export class UpdateRestaurantDto {
  @IsOptional()
  @Transform(({ value }) => trimmed(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @IsOptional() @BlankToNull() @IsString() @MaxLength(1000) description?: string | null;
  @IsOptional() @BlankToNull() @IsEmail() @MaxLength(255) email?: string | null;
  @IsOptional() @BlankToNull() @IsString() @MaxLength(20) phone?: string | null;
  @IsOptional() @BlankToNull() @IsString() @MaxLength(500) address?: string | null;
  @IsOptional() @BlankToNull() @IsString() @MaxLength(100) city?: string | null;
  @IsOptional() @BlankToNull() @IsString() @MaxLength(100) state?: string | null;
  @IsOptional() @BlankToNull() @IsString() @MaxLength(10) pincode?: string | null;
  @IsOptional() @BlankToNull() @IsString() @MaxLength(20) gstNumber?: string | null;

  @IsOptional()
  @BlankToNull()
  @Matches(/^(\/(?!\/)|https:\/\/)\S+$/, { message: 'Upload a logo or use an https:// address' })
  logoUrl?: string | null;
}

export class UpdateSettingsDto {
  @IsOptional() @IsBoolean() allowGuestOrdering?: boolean;
  @IsOptional() @IsBoolean() requirePhoneForOrder?: boolean;
  @IsOptional() @IsBoolean() autoAcceptOrders?: boolean;
  @IsOptional() @IsBoolean() showItemImages?: boolean;
  @IsOptional() @IsBoolean() showUnavailableItems?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(240) orderPreparationTimeMinutes?: number;
  @IsOptional() @IsBoolean() gstEnabled?: boolean;

  /** Total GST; CGST and SGST are each half of it. */
  @IsOptional()
  @Matches(/^\d{1,2}(\.\d{1,2})?$/, { message: 'Enter a GST rate such as 5 or 18' })
  gstPercentage?: string;

  @IsOptional()
  @BlankToNull()
  @Matches(/^rzp_(test|live)_[A-Za-z0-9]+$/, { message: 'A Razorpay key ID starts with rzp_' })
  @MaxLength(100)
  razorpayKeyId?: string | null;

  /** Write-only. Never returned. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  razorpayKeySecret?: string;
}

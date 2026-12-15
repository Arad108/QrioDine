import { CustomerEligibility, OfferApplicableTo } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { blankToNull, trimmed } from '../../common/utils/trim.util';

const AMOUNT = /^\d{1,7}(\.\d{1,2})?$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const BlankToNull = () => Transform(({ value }) => blankToNull(value));

/** The whole offer, sent on create and on every save. */
export class SaveOfferDto {
  @Transform(({ value }) => trimmed(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @IsIn(['percentage', 'flat'])
  type!: 'percentage' | 'flat';

  @Matches(AMOUNT, { message: 'Enter the discount as a number' })
  value!: string;

  /** With a code, guests must type it. Without one, the offer applies by itself. */
  @IsOptional()
  @Transform(({ value }) => {
    const text = blankToNull(value);
    return typeof text === 'string' ? text.toUpperCase() : text;
  })
  @Matches(/^[A-Z0-9]{3,20}$/, { message: 'Use 3 to 20 letters and numbers for the code' })
  code?: string | null;

  @IsOptional()
  @Matches(AMOUNT, { message: 'Enter the minimum order as a number' })
  minOrderAmount?: string;

  @IsOptional()
  @BlankToNull()
  @Matches(AMOUNT, { message: 'Enter the largest discount as a number' })
  maxDiscountAmount?: string | null;

  @IsEnum(OfferApplicableTo)
  applicableTo!: OfferApplicableTo;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  categoryIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  itemIds?: string[];

  @IsIn([CustomerEligibility.all, CustomerEligibility.first_order])
  customerEligibility!: CustomerEligibility;

  @IsOptional() @BlankToNull() @IsDateString() startAt?: string | null;
  @IsOptional() @BlankToNull() @IsDateString() endAt?: string | null;

  /** 0 = Sunday. Empty = every day. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  daysOfWeek?: number[];

  @IsOptional() @BlankToNull() @Matches(CLOCK) timeStart?: string | null;
  @IsOptional() @BlankToNull() @Matches(CLOCK) timeEnd?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  usageLimit?: number | null;

  /** 0 = no limit. Anything else needs the guest's phone number. */
  @IsInt()
  @Min(0)
  @Max(1000)
  perCustomerLimit!: number;

  @IsBoolean()
  isActive!: boolean;
}

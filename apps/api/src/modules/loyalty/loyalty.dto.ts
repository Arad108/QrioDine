import { RewardType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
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
  NotEquals,
  ValidateIf,
} from 'class-validator';
import { trimmed } from '../../common/utils/trim.util';

const AMOUNT = /^\d{1,7}(\.\d{1,2})?$/;
const POSITIVE_AMOUNT = /^(?!0+(\.0+)?$)\d{1,7}(\.\d{1,2})?$/;

export class LoyaltyConfigDto {
  @IsBoolean()
  isEnabled!: boolean;

  /** "1 point for every 10 spent" = earnPointsPerAmount 1, earnAmountDivisor 10. */
  @Matches(POSITIVE_AMOUNT, { message: 'Points must be more than 0' })
  earnPointsPerAmount!: string;

  @Matches(POSITIVE_AMOUNT, { message: 'The amount spent must be more than 0' })
  earnAmountDivisor!: string;

  @Matches(AMOUNT, { message: 'Enter the minimum order as a number' })
  minOrderAmountToEarn!: string;
}

export class SaveRewardDto {
  @Transform(({ value }) => trimmed(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  pointsRequired!: number;

  @IsEnum(RewardType)
  rewardType!: RewardType;

  /** Rupees or percent. Ignored for a free dish. */
  @ValidateIf((dto: SaveRewardDto) => dto.rewardType !== RewardType.free_item)
  @Matches(POSITIVE_AMOUNT, { message: 'The reward must be worth more than 0' })
  rewardValue?: string;

  @ValidateIf((dto: SaveRewardDto) => dto.rewardType === RewardType.free_item)
  @IsUUID()
  freeItemId?: string;

  @IsBoolean()
  isActive!: boolean;
}

export class RedeemDto {
  @IsUUID()
  rewardId!: string;
}

export class AdjustPointsDto {
  @IsInt()
  @NotEquals(0)
  @Min(-1_000_000)
  @Max(1_000_000)
  points!: number;

  @Transform(({ value }) => trimmed(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  reason!: string;
}

export class CustomerSearchDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  search?: string;
}

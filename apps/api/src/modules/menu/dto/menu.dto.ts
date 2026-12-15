import { DietaryType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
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
  ValidateNested,
} from 'class-validator';
import { blankToNull, trimmed } from '../../../common/utils/trim.util';

/** Money travels as text ("120" or "120.50") so it is never a rounded float. */
const PRICE = /^\d{1,7}(\.\d{1,2})?$/;
const PRICE_MESSAGE = 'Enter a price such as 120 or 120.50';
/** A photo we stored, one shipped with the customer app, or a full web address. */
const IMAGE_URL = /^(\/(?!\/)|https:\/\/)\S+$/;

const Trim = () => Transform(({ value }) => trimmed(value));
const BlankToNull = () => Transform(({ value }) => blankToNull(value));

export class CreateCategoryDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @BlankToNull()
  @IsString()
  @MaxLength(500)
  description?: string | null;
}

export class UpdateCategoryDto {
  @IsOptional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @BlankToNull()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ReorderDto {
  /** Every id in its new order. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  ids!: string[];
}

class OptionDto {
  /** Present when editing an existing option, so past orders stay linked to it. */
  @IsOptional()
  @IsUUID()
  id?: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  /** Added to the dish price. */
  @IsString()
  @Matches(PRICE, { message: PRICE_MESSAGE })
  price!: string;
}

export class OptionGroupDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsInt()
  @Min(0)
  @Max(20)
  minSelect!: number;

  @IsInt()
  @Min(1)
  @Max(20)
  maxSelect!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  options!: OptionDto[];
}

class ItemFieldsDto {
  @IsOptional()
  @BlankToNull()
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @IsOptional()
  @BlankToNull()
  @Matches(IMAGE_URL, { message: 'Upload a photo or use an https:// address' })
  @MaxLength(1000)
  imageUrl?: string | null;

  /** Null = not stated. Never guessed. */
  @IsOptional()
  @BlankToNull()
  @IsEnum(DietaryType)
  dietaryType?: DietaryType | null;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @IsOptional()
  @IsBoolean()
  isSpecial?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /** How often the dish stars in the QR opening. 0 = never. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  featuredWeight?: number;

  /** Choose one, e.g. Half / Full. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => OptionGroupDto)
  variantGroups?: OptionGroupDto[];

  /** Extras, e.g. Extra cheese. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => OptionGroupDto)
  addonGroups?: OptionGroupDto[];
}

export class CreateItemDto extends ItemFieldsDto {
  @IsUUID()
  categoryId!: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @IsString()
  @Matches(PRICE, { message: PRICE_MESSAGE })
  price!: string;
}

export class UpdateItemDto extends ItemFieldsDto {
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(PRICE, { message: PRICE_MESSAGE })
  price?: string;
}

export class AvailabilityDto {
  @IsBoolean()
  isAvailable!: boolean;
}

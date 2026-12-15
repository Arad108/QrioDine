import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { blankToNull } from '../../common/utils/trim.util';

const BlankToNull = () => Transform(({ value }) => blankToNull(value));

/** The guest says what they want. Prices are never accepted from the browser. */
export class CartItemDto {
  @IsUUID()
  menuItemId!: string;

  @IsInt()
  @Min(1)
  @Max(50)
  quantity!: number;

  /** Chosen variants and add-ons together. */
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  optionIds: string[] = [];

  @IsOptional()
  @BlankToNull()
  @IsString()
  @MaxLength(200)
  note?: string | null;
}

export class QuoteDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CartItemDto)
  items!: CartItemDto[];

  @IsOptional()
  @BlankToNull()
  @IsString()
  @MaxLength(50)
  couponCode?: string | null;

  @IsOptional()
  @BlankToNull()
  @IsString()
  @MaxLength(20)
  phone?: string | null;
}

export class PlaceOrderDto extends QuoteDto {
  /** Made by the browser once per order, so a retry never orders twice. */
  @IsUUID()
  idempotencyKey!: string;

  /** The total the guest agreed to. If it has changed, they are asked again. */
  @Matches(/^\d{1,8}\.\d{2}$/)
  expectedTotal!: string;

  @IsOptional()
  @BlankToNull()
  @IsString()
  @MaxLength(100)
  name?: string | null;

  @IsOptional()
  @BlankToNull()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

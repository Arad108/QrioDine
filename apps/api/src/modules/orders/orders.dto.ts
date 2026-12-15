import { OrderStatus, PaymentMethod } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { blankToNull } from '../../common/utils/trim.util';

export class SetStatusDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;

  /** Needed to reject or cancel. The guest sees it. */
  @IsOptional()
  @Transform(({ value }) => blankToNull(value))
  @IsString()
  @MaxLength(300)
  reason?: string | null;
}

export class MarkPaidDto {
  /** `counter` covers card machines and anything else. */
  @IsIn([PaymentMethod.cash, PaymentMethod.upi, PaymentMethod.counter])
  method!: PaymentMethod;
}

export class OrderHistoryDto {
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsUUID()
  tableId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  search?: string;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(100_000)
  page: number = 1;
}

export class FeedbackDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @Transform(({ value }) => blankToNull(value))
  @IsString()
  @MaxLength(1000)
  comment?: string | null;
}

import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { blankToNull, trimmed } from '../../common/utils/trim.util';

export class NewAccountDto {
  @Transform(({ value }) => trimmed(value))
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @Transform(({ value }) => trimmed(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName!: string;

  @IsOptional()
  @Transform(({ value }) => blankToNull(value))
  @IsString()
  @MaxLength(100)
  lastName?: string | null;

  @IsOptional()
  @Transform(({ value }) => blankToNull(value))
  @IsString()
  @MaxLength(20)
  phone?: string | null;
}

export class SetActiveDto {
  @IsBoolean()
  isActive!: boolean;
}

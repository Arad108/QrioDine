import { ArrayNotEmpty, IsArray, IsBoolean, IsOptional, IsUUID } from 'class-validator';

export class QrSwitchDto {
  @IsBoolean()
  enabled!: boolean;

  /** Left out: every table of the restaurant. */
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID(undefined, { each: true })
  tableIds?: string[];
}

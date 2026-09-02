import { IsDefined, IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Internal DTO for validation smoke tests during SETUP-002. */
export class PingDto {
  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  message!: string;
}

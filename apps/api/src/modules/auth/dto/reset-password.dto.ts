import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  token!: string;

  /** AUTH.md — minimum 8 characters. */
  @IsString()
  @MinLength(8)
  newPassword!: string;
}

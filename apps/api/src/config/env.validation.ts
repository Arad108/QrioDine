import { plainToInstance, Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export class EnvironmentVariables {
  @IsEnum(['development', 'production', 'test', 'staging'])
  NODE_ENV!: 'development' | 'production' | 'test' | 'staging';

  @Transform(({ value }) => parseInt(String(value), 10))
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT!: number;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  REDIS_URL!: string;

  @IsString()
  @IsNotEmpty()
  JWT_SECRET!: string;

  @IsOptional()
  @IsString()
  JWT_EXPIRY?: string;

  @IsOptional()
  @IsString()
  REFRESH_TOKEN_EXPIRY?: string;

  @IsOptional()
  @IsString()
  CUSTOMER_APP_URL?: string;

  @IsOptional()
  @IsString()
  RESTAURANT_APP_URL?: string;

  @IsOptional()
  @IsString()
  ADMIN_APP_URL?: string;

  @IsOptional()
  @Matches(/^([0-9a-f]{64}|[A-Za-z0-9+/]{43}=)$/i, {
    message: 'ENCRYPTION_KEY must be 32 random bytes as 64 hexadecimal characters or as base64',
  })
  ENCRYPTION_KEY?: string;
}

export function validateEnvironment(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validated, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const messages = errors
      .flatMap((error) => Object.values(error.constraints ?? {}))
      .join('; ');
    throw new Error(`Environment validation failed: ${messages}`);
  }

  if (validated.NODE_ENV === 'production') assertReadyForGuests(validated);
  return validated;
}

/** A live server with a guessable secret or localhost in its QR codes must not start. */
function assertReadyForGuests(env: EnvironmentVariables): void {
  const problems: string[] = [];
  if (env.JWT_SECRET.length < 32 || env.JWT_SECRET.startsWith('replace-with')) {
    problems.push('JWT_SECRET must be a random value of at least 32 characters');
  }
  for (const name of ['CUSTOMER_APP_URL', 'RESTAURANT_APP_URL', 'ADMIN_APP_URL'] as const) {
    if (!env[name]?.startsWith('https://')) problems.push(`${name} must be the app's https address`);
  }
  if (problems.length > 0) throw new Error(`Not ready for production: ${problems.join('; ')}`);
}

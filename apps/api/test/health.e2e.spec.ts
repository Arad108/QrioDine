import 'reflect-metadata';
import { Test, TestingModule } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseModule } from '../src/database/database.module';
import { HealthModule } from '../src/modules/health/health.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import appConfig from '../src/config/app.config';
import databaseConfig from '../src/config/database.config';
import redisConfig from '../src/config/redis.config';
import jwtConfig from '../src/config/jwt.config';
import { validateEnvironment } from '../src/config/env.validation';

describe('Health API (SETUP-002)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.PORT = '3103';
    process.env.DATABASE_URL =
      'postgresql://dinely:dinely_dev_password@localhost:5433/dinely';
    process.env.REDIS_URL = 'redis://:dinely_dev_redis@localhost:6380';
    process.env.JWT_SECRET = 'test-jwt-secret-minimum-length-for-validation';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [appConfig, databaseConfig, redisConfig, jwtConfig],
          validate: validateEnvironment,
        }),
        DatabaseModule,
        HealthModule,
      ],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalInterceptors(new TransformInterceptor());
    app.setGlobalPrefix('api/v1', { exclude: ['health'] });

    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health returns ok', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.success).toBe(true);
    expect(body.data.status).toBe('ok');
  });

  it('GET /unknown returns 404 in standard error format', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/does-not-exist',
    });
    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('POST /api/v1/ping returns 400 on invalid body', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/ping',
      payload: {},
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('POST /api/v1/ping returns echo on valid body', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/ping',
      payload: { message: 'hello' },
    });
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.success).toBe(true);
    expect(body.data.echo).toBe('hello');
  });
});

import { validateSync } from 'class-validator';
import { PingDto } from '../src/modules/health/dto/ping.dto';

describe('PingDto validation', () => {
  it('rejects empty body', () => {
    const dto = new PingDto();
    const errors = validateSync(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe('Environment validation (SETUP-002)', () => {
  it('fails when JWT_SECRET is missing', () => {
    expect(() =>
      validateEnvironment({
        NODE_ENV: 'development',
        PORT: 3103,
        DATABASE_URL: 'postgresql://dinely:pass@localhost:5433/dinely',
        REDIS_URL: 'redis://:pass@localhost:6380',
      }),
    ).toThrow(/Environment validation failed/);
  });
});

import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Logger } from 'nestjs-pino';
import helmet from '@fastify/helmet';
import fastifyCookie from '@fastify/cookie';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: false }),
    { bufferLogs: true },
  );

  app.useLogger(app.get(Logger));

  await app.register(helmet as never);
  await app.register(fastifyCookie);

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

  app.setGlobalPrefix('api/v1', {
    exclude: ['health'],
  });

  app.enableCors({
    origin: [
      process.env.CUSTOMER_APP_URL ?? 'http://localhost:3100',
      process.env.RESTAURANT_APP_URL ?? 'http://localhost:3101',
      process.env.ADMIN_APP_URL ?? 'http://localhost:3102',
    ],
    credentials: true,
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('app.port', 3103);

  await app.listen(port, '0.0.0.0');

  const logger = app.get(Logger);
  logger.log(`DineLy API listening on port ${port}`);
}

void bootstrap();

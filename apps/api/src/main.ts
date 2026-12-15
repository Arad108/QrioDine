import 'reflect-metadata';
import helmet from '@fastify/helmet';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: false }),
    { bufferLogs: true },
  );
  const logger = app.get(Logger);
  app.useLogger(logger);
  app.enableShutdownHooks();

  await app.register(helmet as never);
  await configureApp(app);

  const config = app.get(ConfigService);
  app.enableCors({
    origin: [
      config.getOrThrow<string>('app.customerAppUrl'),
      config.getOrThrow<string>('app.restaurantAppUrl'),
      config.getOrThrow<string>('app.adminAppUrl'),
    ],
    credentials: true,
  });

  const port = config.getOrThrow<number>('app.port');
  await app.listen(port, '0.0.0.0');
  logger.log(`QrioDine API listening on port ${port}`);
}

void bootstrap();

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import appConfig from './config/app.config';
import databaseConfig from './config/database.config';
import redisConfig from './config/redis.config';
import jwtConfig from './config/jwt.config';
import { validateEnvironment } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RestaurantsModule } from './modules/restaurants/restaurants.module';
import { TablesModule } from './modules/tables/tables.module';
import { QrCodesModule } from './modules/qr-codes/qr-codes.module';
import { MenuModule } from './modules/menu/menu.module';
import { MediaModule } from './modules/media/media.module';
import { StaffModule } from './modules/staff/staff.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { LoyaltyModule } from './modules/loyalty/loyalty.module';
import { OffersModule } from './modules/offers/offers.module';
import { UpsellModule } from './modules/upsell/upsell.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { LicencesModule } from './modules/licences/licences.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AuditModule } from './modules/audit/audit.module';
import { AdminModule } from './modules/admin/admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, redisConfig, jwtConfig],
      validate: validateEnvironment,
      envFilePath: ['.env'],
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        transport:
          process.env.NODE_ENV !== 'production'
            ? { target: 'pino-pretty', options: { singleLine: true } }
            : undefined,
        // Hosts ask for the health pages every few seconds, which would bury everything else.
        autoLogging: { ignore: (req) => req.url?.startsWith('/health') ?? false },
        // Anyone with one of these could act as that person.
        redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
      },
    }),
    DatabaseModule,
    HealthModule,
    AuthModule,
    UsersModule,
    RestaurantsModule,
    TablesModule,
    QrCodesModule,
    MenuModule,
    MediaModule,
    StaffModule,
    OrdersModule,
    PaymentsModule,
    LoyaltyModule,
    OffersModule,
    UpsellModule,
    AnalyticsModule,
    SubscriptionsModule,
    LicencesModule,
    NotificationsModule,
    AuditModule,
    AdminModule,
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { DevEmailAdapter } from './adapters/dev-email.adapter';
import { EMAIL_ADAPTER, EmailAdapter } from './adapters/email-adapter.interface';
import { ResendEmailAdapter } from './adapters/resend-email.adapter';
import { NotificationsService } from './notifications.service';

@Module({
  providers: [
    DevEmailAdapter,
    ResendEmailAdapter,
    {
      provide: EMAIL_ADAPTER,
      inject: [ResendEmailAdapter, DevEmailAdapter],
      useFactory: (resend: ResendEmailAdapter, dev: DevEmailAdapter): EmailAdapter =>
        resend.isConfigured ? resend : dev,
    },
    NotificationsService,
  ],
  exports: [NotificationsService, DevEmailAdapter],
})
export class NotificationsModule {}

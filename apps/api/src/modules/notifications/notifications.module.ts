import { Module } from '@nestjs/common';
import { DevEmailAdapter } from './adapters/dev-email.adapter';
import { EMAIL_ADAPTER } from './adapters/email-adapter.interface';
import { NotificationsService } from './notifications.service';

@Module({
  providers: [
    DevEmailAdapter,
    {
      provide: EMAIL_ADAPTER,
      useExisting: DevEmailAdapter,
    },
    NotificationsService,
  ],
  exports: [NotificationsService, DevEmailAdapter],
})
export class NotificationsModule {}

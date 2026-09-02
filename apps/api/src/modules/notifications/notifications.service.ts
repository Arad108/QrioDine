import { Inject, Injectable } from '@nestjs/common';
import { buildPasswordResetEmail } from './email-templates/password-reset.template';
import {
  EMAIL_ADAPTER,
  EmailAdapter,
} from './adapters/email-adapter.interface';

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(EMAIL_ADAPTER) private readonly emailAdapter: EmailAdapter,
  ) {}

  async sendPasswordResetEmail(
    to: string,
    resetLink: string,
  ): Promise<void> {
    const template = buildPasswordResetEmail({ resetLink });
    await this.emailAdapter.send({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }
}

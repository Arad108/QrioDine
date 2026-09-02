import { Injectable, Logger } from '@nestjs/common';
import { EmailAdapter, EmailMessage } from './email-adapter.interface';

/**
 * Development/test email adapter — records messages in memory.
 * Never sends real email. Raw reset tokens must not be logged.
 */
@Injectable()
export class DevEmailAdapter implements EmailAdapter {
  private readonly logger = new Logger(DevEmailAdapter.name);
  private readonly sentMessages: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<void> {
    this.sentMessages.push(message);
    this.logger.log(`Email queued for ${message.to}: ${message.subject}`);
  }

  getSentMessages(): EmailMessage[] {
    return [...this.sentMessages];
  }

  clearSentMessages(): void {
    this.sentMessages.length = 0;
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailAdapter, EmailMessage } from './email-adapter.interface';

const TIMEOUT_MS = 10_000;

/** Real email through resend.com. Used when RESEND_API_KEY and EMAIL_FROM are set. */
@Injectable()
export class ResendEmailAdapter implements EmailAdapter {
  private readonly logger = new Logger(ResendEmailAdapter.name);

  constructor(private readonly config: ConfigService) {}

  get isConfigured(): boolean {
    return Boolean(this.config.get('app.resendApiKey') && this.config.get('app.emailFrom'));
  }

  /** A failed email is logged, not thrown: telling the visitor would reveal that the account exists. */
  async send({ to, subject, html, text }: EmailMessage): Promise<void> {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.getOrThrow<string>('app.resendApiKey')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: this.config.get('app.emailFrom'), to, subject, html, text }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) this.logger.error(`Email "${subject}" was refused: ${response.status}`);
    } catch (error) {
      this.logger.error(`Email "${subject}" was not sent: ${(error as Error).message}`);
    }
  }
}

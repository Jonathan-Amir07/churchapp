import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Outgoing email. No email provider is configured yet, so messages are not
 * delivered. In development the reset link is written to the log so the flow
 * can be exercised; in production nothing sensitive is logged.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async sendPasswordResetEmail(email: string, resetToken: string) {
    const baseUrl = this.config.get<string>(
      'WEB_APP_URL',
      'http://localhost:3000',
    );
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

    if (this.config.get('NODE_ENV') === 'production') {
      this.logger.warn(
        'Password reset requested but no email provider is configured; nothing was sent.',
      );
      return false;
    }

    this.logger.log(`[DEV ONLY] Password reset link for ${email}: ${resetUrl}`);
    return true;
  }
}

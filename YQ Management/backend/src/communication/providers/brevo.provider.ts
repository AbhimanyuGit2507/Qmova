import { Injectable, Logger } from '@nestjs/common';
import { AwsSesEmailProvider } from './aws-ses.provider';

/**
 * @deprecated Brevo has been migrated to AWS SES. Use AwsSesEmailProvider instead.
 */
@Injectable()
export class BrevoProvider extends AwsSesEmailProvider {
  private readonly deprecationLogger = new Logger(BrevoProvider.name);
  constructor() {
    super();
    this.deprecationLogger.warn(
      'BrevoProvider is deprecated. Mail is dispatched via AwsSesEmailProvider.',
    );
  }
}

import {
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  Post,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { GoogleCalendarWatchService } from './google-calendar-watch.service';

/**
 * Receiver for Google Calendar push notifications (events.watch). Public by
 * necessity: authenticity comes from the per-channel secret token Google echoes
 * back. Google sends no body; everything is in X-Goog-* headers.
 */
@Controller('webhooks/google-calendar')
@SkipThrottle()
export class GoogleCalendarWebhookController {
  constructor(private readonly watches: GoogleCalendarWatchService) {}

  @Post()
  @HttpCode(200)
  async receive(
    @Headers('x-goog-channel-id') channelId?: string,
    @Headers('x-goog-channel-token') token?: string,
    @Headers('x-goog-resource-id') resourceId?: string,
    @Headers('x-goog-resource-state') resourceState?: string,
    @Headers('x-goog-message-number') messageNumber?: string,
  ) {
    const ok = await this.watches.handleNotification({
      channelId,
      token,
      resourceId,
      resourceState,
      messageNumber,
    });
    // Same answer for unknown channel and bad token: no oracle for channel ids.
    if (!ok) throw new ForbiddenException();
    return { ok: true };
  }
}

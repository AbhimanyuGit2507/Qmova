import { Controller, Post, Body, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PublicCheckinService } from './public-checkin.service';

@Controller('public-checkin')
export class PublicCheckinController {
  constructor(private readonly service: PublicCheckinService) {}

  // A waiting room shares one address.
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('send-otp')
  sendOtp(
    @Body()
    body: {
      phone?: string;
      email?: string;
      tenantId: string;
      locationId?: string;
    },
  ) {
    return this.service.sendOtp(body);
  }

  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('verify-otp')
  verifyOtp(
    @Body()
    body: {
      phone?: string;
      email?: string;
      tenantId: string;
      locationId?: string;
      code: string;
    },
  ) {
    return this.service.verifyOtp(body);
  }

  @Post(':visitId/confirm')
  confirmCheckIn(
    @Param('visitId') visitId: string,
    @Body()
    body: { sessionToken: string; latitude?: number; longitude?: number },
  ) {
    return this.service.confirmCheckIn(visitId, body.sessionToken, {
      latitude: body.latitude,
      longitude: body.longitude,
    });
  }
}

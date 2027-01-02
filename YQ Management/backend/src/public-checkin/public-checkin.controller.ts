import { Controller, Post, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PublicCheckinService } from './public-checkin.service';
import { CheckedBody } from '../common/checked-body';
import {
  ConfirmCheckinDto,
  SendCheckinOtpDto,
  VerifyCheckinOtpDto,
} from './dto/public-checkin.dto';

@Controller('public-checkin')
export class PublicCheckinController {
  constructor(private readonly service: PublicCheckinService) {}

  // A waiting room shares one address.
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('send-otp')
  sendOtp(@CheckedBody(SendCheckinOtpDto) body: SendCheckinOtpDto) {
    return this.service.sendOtp(body);
  }

  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('verify-otp')
  verifyOtp(@CheckedBody(VerifyCheckinOtpDto) body: VerifyCheckinOtpDto) {
    return this.service.verifyOtp(body);
  }

  @Post(':visitId/confirm')
  confirmCheckIn(
    @Param('visitId') visitId: string,
    @CheckedBody(ConfirmCheckinDto) body: ConfirmCheckinDto,
  ) {
    return this.service.confirmCheckIn(visitId, body.sessionToken, {
      latitude: body.latitude,
      longitude: body.longitude,
    });
  }
}

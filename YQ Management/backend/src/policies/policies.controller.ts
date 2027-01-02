import {
  Controller,
  Post,
  Req,
  UseGuards,
  Ip,
  Headers,
  Get,
} from '@nestjs/common';
import { CheckedBody } from '../common/checked-body';
import { AcceptPolicyDto, CookiePreferencesDto } from './dto/policy.dto';
import { PoliciesService } from './policies.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@Controller('policies')
export class PoliciesController {
  constructor(private readonly policiesService: PoliciesService) {}

  @UseGuards(JwtAuthGuard)
  @Get('accepted')
  async getAcceptedPolicies(@Req() req: AuthenticatedRequest) {
    return this.policiesService.getAcceptedPolicies(req.user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('accept')
  async acceptPolicy(
    @Req() req: AuthenticatedRequest,
    @CheckedBody(AcceptPolicyDto) body: AcceptPolicyDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.policiesService.acceptPolicy(
      req.user.userId,
      body.type as any,
      body.version,
      ip,
      userAgent,
    );
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Post('cookie-preferences')
  async saveCookiePreferences(
    @Req() req: any,
    @CheckedBody(CookiePreferencesDto) body: CookiePreferencesDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    const userId = req.user?.userId;
    return this.policiesService.saveCookiePreferences(
      userId,
      body.anonymousId,
      body.preferences,
      ip,
      userAgent,
    );
  }
}

import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from '../auth/auth.service';
import { SsoLoginError, SsoService } from './sso.service';

const frontendUrl = () => process.env.FRONTEND_URL || 'http://localhost:3001';

/** Same cookie the password / Google login sets (see AuthController). */
function setSessionCookie(res: any, accessToken: string) {
  res.cookie('token', accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/',
    domain:
      process.env.COOKIE_DOMAIN ||
      (process.env.NODE_ENV === 'production'
        ? process.env.FRONTEND_DOMAIN || '.qmova.yqbuddy.com'
        : undefined),
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

/** Public SSO endpoints. Every outcome is a redirect to the web app. */
@Controller('auth/sso')
@UseGuards(ThrottlerGuard)
export class SsoAuthController {
  constructor(
    private readonly sso: SsoService,
    private readonly auth: AuthService,
  ) {}

  private fail(res: any, e: unknown) {
    const code = e instanceof SsoLoginError ? e.code : 'SSO_PROVIDER_ERROR';
    return res.redirect(
      `${frontendUrl()}/login?error=${encodeURIComponent(code)}`,
    );
  }

  private async finish(
    res: any,
    result: { user: any; isNewUser: boolean },
    ip: string,
    userAgent: string,
  ) {
    const { access_token } = await this.auth.login(result.user, ip, userAgent);
    setSessionCookie(res, access_token);
    const settings =
      (result.user?.personalSettings as Record<string, any>) || {};
    const url = frontendUrl();
    if (result.user.role === 'SUPER_ADMIN') {
      return res.redirect(`${url}/super-admin?token=${access_token}`);
    }
    if (!settings.onboardingCompleted) {
      return res.redirect(`${url}/onboarding?token=${access_token}`);
    }
    return res.redirect(`${url}/dashboard?token=${access_token}`);
  }

  @Get('oidc/callback')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async oidcCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Res() res: any,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    try {
      const result = await this.sso.handleOidcCallback(
        { code, state, error },
        { ip, userAgent },
      );
      return await this.finish(res, result, ip, userAgent);
    } catch (e) {
      return this.fail(res, e);
    }
  }

  @Post('saml/acs')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async samlAcs(
    @Body() body: { SAMLResponse?: string; RelayState?: string },
    @Res() res: any,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    try {
      const result = await this.sso.handleSamlAcs(
        { SAMLResponse: body?.SAMLResponse, RelayState: body?.RelayState },
        { ip, userAgent },
      );
      return await this.finish(res, result, ip, userAgent);
    } catch (e) {
      return this.fail(res, e);
    }
  }

  /** `tenantSlugOrDomain` is a workspace subdomain, an email domain or a work email. */
  @Get(':tenantSlugOrDomain/start')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async start(
    @Param('tenantSlugOrDomain') target: string,
    @Query('login_hint') loginHint: string,
    @Res() res: any,
  ) {
    try {
      const { url } = await this.sso.start(target, loginHint);
      return res.redirect(url);
    } catch (e) {
      return this.fail(res, e);
    }
  }
}

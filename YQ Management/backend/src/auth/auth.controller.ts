import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';
import { BillingException } from '../billing/errors/billing-exceptions';
import { GoogleAuthGuard } from './google-auth.guard';
import {
  Controller,
  Post,
  Body,
  Patch,
  UnauthorizedException,
  Get,
  UseGuards,
  Req,
  Res,
  Logger,
  Ip,
  Headers,
  Delete,
  Param,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { AuthGuard } from '@nestjs/passport';
import { EmailService } from '../email/email.service';
import { ThrottlerGuard, Throttle } from '@nestjs/throttler';
import { PasswordResetService } from './password-reset.service';
import type { AuthenticatedRequest } from './types/auth.types';
import { RedisService } from '../redis/redis.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { parseUserAgent } from './utils/user-agent.util';
import {
  LoginBodyDto,
  RegisterBodyDto,
  EmailOtpDto,
  ResendOtpDto,
  EmailOnlyDto,
  ResetPasswordDto,
  ChangePasswordDto,
  SwitchTenantDto,
  InviteCodeDto,
  PersonalSettingsBodyDto,
} from './dto/auth.dto';
import { stripTenantSecrets } from '../tenant/tenant-secrets';

/** Strip secret User columns before a user row goes into a response. */
export function toPublicUser<T extends object | null | undefined>(user: T) {
  if (!user) return user;
  const {
    password: _password,
    otpCode: _otpCode,
    otpExpiresAt: _otpExpiresAt,
    ...rest
  } = user as Record<string, unknown>;
  return rest as Omit<NonNullable<T>, 'password' | 'otpCode' | 'otpExpiresAt'>;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    private readonly emailService: EmailService,
    private readonly passwordResetService: PasswordResetService,
    private readonly redisService: RedisService,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 15, ttl: 60000 } }) // 15 requests per minute
  @Post('login')
  async login(
    @Body() body: LoginBodyDto,
    @Res({ passthrough: true }) res: any,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    const email = body.email?.trim();
    const user = await this.authService.validateUser(email, body.password);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isSuperAdmin =
      user.role === 'SUPER_ADMIN' ||
      (process.env.SUPER_ADMIN_EMAIL &&
        user.email?.toLowerCase() ===
          process.env.SUPER_ADMIN_EMAIL.toLowerCase());

    const isDemo = Boolean(user.isDemo);

    if (isSuperAdmin || isDemo) {
      if (
        isDemo &&
        user.demoExpiresAt &&
        new Date(user.demoExpiresAt) < new Date()
      ) {
        throw new UnauthorizedException(
          'Demo access has expired. Please contact support or upgrade your subscription.',
        );
      }

      const { access_token } = await this.authService.login(
        user,
        ip,
        userAgent,
      );
      res.cookie('token', access_token, {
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
      return {
        success: true,
        requiresOtp: false,
        user: toPublicUser(user),
        access_token,
      };
    }

    await this.authService.generateAndSendOTP(body.email, 'login');
    return { success: true, requiresOtp: true, email: body.email };
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 3, ttl: 60000 } }) // 3 requests per minute for resending OTPs
  @Post('resend-otp')
  async resendOtp(@Body() body: ResendOtpDto) {
    const purpose = body.purpose || 'login';
    if (purpose === 'signup') {
      const exists = await this.redisService.client.exists(
        `pending_signup:${body.email}`,
      );
      if (!exists) {
        throw new UnauthorizedException(
          'Signup session expired. Please register again.',
        );
      }
      // Extend the pending signup session by another 15 minutes
      await this.redisService.client.expire(
        `pending_signup:${body.email}`,
        15 * 60,
      );
    } else if (purpose === 'login') {
      const existing = await this.usersService.findOneByEmail(body.email);
      if (existing) {
        await this.authService.assertPasswordLoginAllowed(existing);
      }
    }

    await this.authService.generateAndSendOTP(body.email, purpose);
    return {
      success: true,
      message: 'A new verification code has been sent to your email.',
    };
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 300000 } }) // 5 requests per 5 minutes
  @Post('verify-login')
  async verifyLogin(
    @Body() body: EmailOtpDto,
    @Res({ passthrough: true }) res: any,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    const user = await this.authService.verifyOTP(
      body.email,
      body.otp,
      'login',
    );
    if (!user) throw new UnauthorizedException('Invalid or expired OTP');
    await this.authService.assertPasswordLoginAllowed(user);

    const { access_token } = await this.authService.login(user, ip, userAgent);

    res.cookie('token', access_token, {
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
    return { success: true, user: toPublicUser(user), access_token };
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('logout')
  async logout(@Req() req: any, @Res({ passthrough: true }) res: any) {
    if (req.user?.jti) {
      await this.redisService.client.set(
        `blocklist:${req.user.jti}`,
        '1',
        'EX',
        7 * 24 * 60 * 60,
      );
    }

    const currentToken =
      req.cookies?.token ||
      (req.headers.authorization
        ? req.headers.authorization.replace('Bearer ', '').trim()
        : null);

    if (currentToken && req.user?.sub) {
      await this.usersService['prisma'].userSession
        .updateMany({
          where: { userId: req.user.sub, token: currentToken },
          data: { isRevoked: true },
        })
        .catch(() => {});
    }

    res.clearCookie('token', {
      path: '/',
      domain:
        process.env.COOKIE_DOMAIN ||
        (process.env.NODE_ENV === 'production'
          ? process.env.FRONTEND_DOMAIN || '.qmova.yqbuddy.com'
          : undefined),
    });
    return { success: true, message: 'Logged out successfully' };
  }

  @UseGuards(ThrottlerGuard)
  @Post('register')
  async register(@Body() body: RegisterBodyDto) {
    const existingUser = await this.usersService.findOneByEmail(body.email);
    if (existingUser) {
      throw new UnauthorizedException('Email already in use');
    }

    const pendingSignup = {
      email: body.email,
      password: body.password,
      fullName: body.fullName,
      inviteCode: body.inviteCode?.trim() || undefined,
    };

    await this.redisService.client.set(
      `pending_signup:${body.email}`,
      JSON.stringify(pendingSignup),
      'EX',
      15 * 60,
    );

    await this.authService.generateAndSendOTP(body.email, 'signup');

    return { success: true, requiresOtp: true, email: body.email };
  }

  @UseGuards(ThrottlerGuard)
  @Post('verify-signup')
  async verifySignup(
    @Body() body: EmailOtpDto,
    @Res({ passthrough: true }) res: any,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    const pendingSignupRaw = await this.redisService.client.get(
      `pending_signup:${body.email}`,
    );
    if (!pendingSignupRaw) {
      throw new UnauthorizedException(
        'Signup session expired. Please register again.',
      );
    }
    const pendingSignup = JSON.parse(pendingSignupRaw);

    await this.authService.verifyOTP(body.email, body.otp, 'signup');

    let user = await this.usersService.findOneByEmail(body.email);
    if (!user) {
      user = pendingSignup.inviteCode
        ? await this.authService.registerInvitedUser(
            body.email,
            pendingSignup.password,
            pendingSignup.fullName,
            pendingSignup.inviteCode,
          )
        : await this.authService.registerUser(
            body.email,
            pendingSignup.password,
            pendingSignup.fullName,
          );

      // Record agreed terms & privacy acceptance from signup form
      try {
        const prisma = this.usersService['prisma'];
        const tos = await prisma.policy.upsert({
          where: { type_version: { type: 'TERMS_OF_SERVICE', version: '1.0' } },
          update: {},
          create: {
            type: 'TERMS_OF_SERVICE',
            version: '1.0',
            content: 'Terms of Service v1.0',
            active: true,
          },
        });
        const privacy = await prisma.policy.upsert({
          where: { type_version: { type: 'PRIVACY_POLICY', version: '1.0' } },
          update: {},
          create: {
            type: 'PRIVACY_POLICY',
            version: '1.0',
            content: 'Privacy Policy v1.0',
            active: true,
          },
        });
        await prisma.policyAcceptance.createMany({
          data: [
            { userId: user.id, policyId: tos.id, ipAddress: ip, userAgent },
            { userId: user.id, policyId: privacy.id, ipAddress: ip, userAgent },
          ],
          skipDuplicates: true,
        });
      } catch (e) {
        new Logger(AuthController.name).warn(
          'Failed to auto-record policy acceptance on signup',
          e,
        );
      }
    }

    await this.redisService.client.del(`pending_signup:${body.email}`);

    this.emailService
      .sendWelcomeEmail(user.email, pendingSignup.fullName || '')
      .catch((err) =>
        new Logger(AuthController.name).error(
          'Failed to send welcome email',
          err,
        ),
      );

    this.emailService
      .addContactToMarketingList(user.email)
      .catch((err) =>
        new Logger(AuthController.name).error(
          'Failed to add contact to marketing list',
          err,
        ),
      );

    const { access_token } = await this.authService.login(user, ip, userAgent);

    res.cookie('token', access_token, {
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

    return { success: true, user: toPublicUser(user), access_token };
  }

  @Get('google')
  @UseGuards(GoogleAuthGuard)
  async googleAuth(@Req() req: any) {
    // Initiates the Google OAuth2 login flow
  }

  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleAuthRedirect(
    @Req() req: any,
    @Res() res: any,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';

    const intent = req.query.state || 'login';

    if (req.user?._oauthError) {
      if (intent === 'link_tenant' || intent === 'link_tenant_onboarding') {
        return res.redirect(
          `${frontendUrl}/dashboard/settings/integrations?googleAuth=error`,
        );
      }
      const redirectPage = intent === 'signup' ? 'register' : 'login';
      return res.redirect(
        `${frontendUrl}/${redirectPage}?error=${req.user._oauthError}`,
      );
    }

    const { access_token } = await this.authService.login(
      req.user,
      ip,
      userAgent,
    );

    res.cookie('token', access_token, {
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

    const isSuperAdmin =
      req.user?.role === 'SUPER_ADMIN' ||
      (process.env.SUPER_ADMIN_EMAIL &&
        req.user?.email?.toLowerCase() ===
          process.env.SUPER_ADMIN_EMAIL.toLowerCase());
    const personalSettings =
      (req.user?.personalSettings as Record<string, any>) || {};
    const isNewUser =
      req.user.isNewUser ||
      (!personalSettings.onboardingCompleted && !isSuperAdmin);

    if (intent === 'link_tenant') {
      res.redirect(
        `${frontendUrl}/dashboard/settings/integrations?googleAuth=success`,
      );
    } else if (intent === 'link_tenant_onboarding') {
      // User connected google from onboarding step 3.
      // Add a parameter so the frontend knows they succeeded.
      res.redirect(
        `${frontendUrl}/onboarding?token=${access_token}&googleAuth=success`,
      );
    } else if (isSuperAdmin) {
      res.redirect(`${frontendUrl}/super-admin?token=${access_token}`);
    } else if (isNewUser) {
      res.redirect(`${frontendUrl}/onboarding?token=${access_token}`);
    } else {
      res.redirect(`${frontendUrl}/dashboard?token=${access_token}`);
    }
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('me')
  async getProfile(@Req() req: any) {
    if (req.user?.userId) {
      const user = await this.usersService['prisma'].user.findUnique({
        where: { id: req.user.userId },
        include: {
          tenant: true,
          policyAcceptances: {
            include: { policy: true },
          },
        },
      });

      let staffId = req.user.staffId;
      if (!staffId && user) {
        const staff = await this.usersService['prisma'].staff.findFirst({
          where: {
            tenantId: user.tenantId,
            OR: [
              { userId: user.id },
              ...(user.email ? [{ email: user.email }] : []),
            ],
          },
          select: { id: true },
        });
        if (staff) {
          staffId = staff.id;
        }
      }

      const safe = toPublicUser(user);
      if (safe?.tenant) {
        const tenant = stripTenantSecrets(safe.tenant);
        return { ...req.user, ...safe, tenant, staffId };
      }
      return { ...req.user, ...safe, staffId };
    }
    return req.user;
  }

  /** Always 200: `{ user: null }` when signed out, otherwise what /me returns. */
  @UseGuards(OptionalJwtAuthGuard)
  @Get('session')
  async getSession(@Req() req: any) {
    return { user: req.user ? await this.getProfile(req) : null };
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('sessions')
  async getSessions(@Req() req: any) {
    const MAX_ALLOWED_DEVICES = 2;
    const userId = req.user.sub || req.user.userId;

    let sessions = await this.usersService['prisma'].userSession.findMany({
      where: {
        userId,
        isRevoked: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastActiveAt: 'desc' },
    });

    // Auto-evict any legacy sessions that exceed the 2-device cap
    if (sessions.length > MAX_ALLOWED_DEVICES) {
      const activeSessions = sessions.slice(0, MAX_ALLOWED_DEVICES);
      const staleSessions = sessions.slice(MAX_ALLOWED_DEVICES);

      for (const stale of staleSessions) {
        await this.usersService['prisma'].userSession
          .update({
            where: { id: stale.id },
            data: { isRevoked: true },
          })
          .catch(() => {});

        try {
          const decoded: any = this.authService['jwtService'].decode(
            stale.token,
          );
          if (decoded?.jti) {
            await this.redisService.client.set(
              `blocklist:${decoded.jti}`,
              '1',
              'EX',
              7 * 24 * 60 * 60,
            );
          }
        } catch {}
      }
      sessions = activeSessions;
    }

    const currentToken =
      req.cookies?.token ||
      (req.headers.authorization
        ? req.headers.authorization.replace('Bearer ', '').trim()
        : null);

    return sessions.map((s) => {
      const dev =
        s.deviceInfo && (s.deviceInfo as any).browser
          ? (s.deviceInfo as any)
          : parseUserAgent(s.userAgent || (s.deviceInfo as any)?.raw);

      const isCurrentSession =
        (currentToken && s.token === currentToken) ||
        Boolean(req.cookies?.token === s.token) ||
        Boolean(req.headers.authorization?.includes(s.token));

      return {
        id: s.id,
        ipAddress: s.ipAddress,
        userAgent: s.userAgent,
        deviceInfo: {
          raw: dev.raw || s.userAgent,
          browser: dev.browser,
          os: dev.os,
          deviceType: dev.deviceType,
          clientName: dev.clientName,
        },
        lastActiveAt: s.lastActiveAt,
        createdAt: s.createdAt,
        isCurrentSession,
      };
    });
  }

  @UseGuards(AuthGuard('jwt'))
  @Delete('sessions/:id')
  async revokeSession(@Req() req: any, @Param('id') id: string) {
    const userId = req.user.sub || req.user.userId;
    const session = await this.usersService['prisma'].userSession.findUnique({
      where: { id },
    });
    if (!session || session.userId !== userId) {
      throw new UnauthorizedException('Session not found');
    }
    await this.usersService['prisma'].userSession.update({
      where: { id },
      data: { isRevoked: true },
    });

    // Parse token for jti to blocklist it in Redis
    try {
      const decoded: any = this.authService['jwtService'].decode(session.token);
      if (decoded?.jti) {
        await this.redisService.client.set(
          `blocklist:${decoded.jti}`,
          '1',
          'EX',
          7 * 24 * 60 * 60,
        );
      }
    } catch (e) {}

    return { success: true };
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('sessions/revoke-others')
  async revokeOtherSessions(@Req() req: any) {
    const userId = req.user.sub || req.user.userId;
    const currentToken =
      req.cookies?.token ||
      (req.headers.authorization
        ? req.headers.authorization.replace('Bearer ', '').trim()
        : null);

    const otherSessions = await this.usersService[
      'prisma'
    ].userSession.findMany({
      where: {
        userId,
        isRevoked: false,
        ...(currentToken ? { token: { not: currentToken } } : {}),
      },
    });

    for (const session of otherSessions) {
      await this.usersService['prisma'].userSession
        .update({
          where: { id: session.id },
          data: { isRevoked: true },
        })
        .catch(() => {});

      try {
        const decoded: any = this.authService['jwtService'].decode(
          session.token,
        );
        if (decoded?.jti) {
          await this.redisService.client.set(
            `blocklist:${decoded.jti}`,
            '1',
            'EX',
            7 * 24 * 60 * 60,
          );
        }
      } catch {}
    }

    return { success: true, count: otherSessions.length };
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('google/disconnect')
  async disconnectGoogle(@Req() req: any) {
    const userId = req.user.sub || req.user.userId;
    const user = await this.usersService.findOneById(userId);
    if (!user) throw new UnauthorizedException('User not found');

    if (!user.password) {
      throw new BadRequestException(
        'You must set a password before disconnecting your Google account so you do not get locked out of your workspace.',
      );
    }

    await this.usersService['prisma'].user.update({
      where: { id: user.id },
      data: { googleId: null },
    });

    await this.usersService['prisma'].googleIntegration
      .deleteMany({
        where: { tenantId: user.tenantId, email: user.email },
      })
      .catch(() => {});

    return {
      success: true,
      message: 'Google account disconnected successfully.',
    };
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('security-overview')
  async getSecurityOverview(@Req() req: any) {
    const userId = req.user.sub || req.user.userId;
    const user = await this.usersService.findOneById(userId);
    if (!user) throw new UnauthorizedException('User not found');

    const sessions = await this.usersService['prisma'].userSession.findMany({
      where: {
        userId,
        isRevoked: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastActiveAt: 'desc' },
    });

    const googleIntegration = await this.usersService[
      'prisma'
    ].googleIntegration.findFirst({
      where: { tenantId: user.tenantId, email: user.email },
      select: { email: true, createdAt: true },
    });

    return {
      userId: user.id,
      email: user.email,
      role: user.role,
      hasPassword: Boolean(user.password),
      googleConnected: Boolean(user.googleId),
      googleEmail:
        googleIntegration?.email || (user.googleId ? user.email : null),
      activeDeviceCount: sessions.length,
      maxAllowedDevices: 2,
      isDeviceCapReached: sessions.length >= 2,
      twoFactorEnabled: true,
      twoFactorMethod: 'EMAIL_OTP',
    };
  }

  @UseGuards(AuthGuard('jwt'))
  @Patch('personal-settings')
  async updatePersonalSettings(
    @Req() req: AuthenticatedRequest,
    @Body() body: PersonalSettingsBodyDto,
  ) {
    const user = await this.usersService['prisma'].user.findUnique({
      where: { id: req.user.sub },
    });
    let currentSettings = (user?.personalSettings as any) || {};

    if (body.theme !== undefined)
      currentSettings = { ...currentSettings, theme: body.theme };
    if (body.language !== undefined)
      currentSettings = { ...currentSettings, language: body.language };
    if (body.notificationsEnabled !== undefined)
      currentSettings = {
        ...currentSettings,
        notificationsEnabled: body.notificationsEnabled,
      };
    if (body.onboardingCompleted !== undefined)
      currentSettings = {
        ...currentSettings,
        onboardingCompleted: body.onboardingCompleted,
      };
    if (body.signupPlan !== undefined)
      currentSettings = { ...currentSettings, signupPlan: body.signupPlan };
    if (body.fullName !== undefined)
      currentSettings = { ...currentSettings, fullName: body.fullName };
    if (body.phone !== undefined)
      currentSettings = { ...currentSettings, phone: body.phone };
    if (body.location !== undefined)
      currentSettings = { ...currentSettings, location: body.location };
    if (body.timezone !== undefined)
      currentSettings = { ...currentSettings, timezone: body.timezone };
    if (body.address !== undefined)
      currentSettings = { ...currentSettings, address: body.address };

    const updates = { personalSettings: currentSettings };

    const updatedUser = await this.usersService['prisma'].user.update({
      where: { id: req.user.sub },
      data: updates,
      select: { id: true, email: true, role: true, personalSettings: true },
    });

    if (
      (body.companyName || body.subdomain) &&
      (req.user.role === 'ADMIN' ||
        req.user.role === 'SUPER_ADMIN' ||
        req.user.role === 'OWNER')
    ) {
      if (req.user.tenantId) {
        try {
          const tenant = await this.usersService['prisma'].tenant.findUnique({
            where: { id: req.user.tenantId },
          });
          if (tenant) {
            const dataToUpdate: any = {};
            const updatedName = body.companyName || tenant.name;
            if (body.companyName) dataToUpdate.name = body.companyName;
            if (body.subdomain) dataToUpdate.subdomain = body.subdomain;

            const ce: any = tenant.customerExperience || {};
            let ceNeedsUpdate = false;

            if (!ce.portal) {
              ce.portal = {};
              ceNeedsUpdate = true;
            }
            if (!ce.portal.welcomeTitle) {
              ce.portal.welcomeTitle = `Welcome to ${updatedName}`;
              ceNeedsUpdate = true;
            }
            if (!ce.portal.welcomeMessage) {
              ce.portal.welcomeMessage =
                'Please enter your details to proceed...';
              ceNeedsUpdate = true;
            }
            if (!ce.portal.supportContact) {
              ce.portal.supportContact = req.user.email;
              ceNeedsUpdate = true;
            }
            if (!ce.feedback) {
              ce.feedback = {
                enabled: true,
                questions: [
                  {
                    id: 'fb_q1_rating',
                    type: 'rating',
                    label: 'How was your experience today?',
                    required: true,
                  },
                  {
                    id: 'fb_q2_comments',
                    type: 'textarea',
                    label: 'Any additional feedback?',
                    required: false,
                  },
                ],
              };
              ceNeedsUpdate = true;
            } else if (
              !ce.feedback.questions ||
              ce.feedback.questions.length === 0
            ) {
              ce.feedback.questions = [
                {
                  id: 'fb_q1_rating',
                  type: 'rating',
                  label: 'How was your experience today?',
                  required: true,
                },
                {
                  id: 'fb_q2_comments',
                  type: 'textarea',
                  label: 'Any additional feedback?',
                  required: false,
                },
              ];
              ceNeedsUpdate = true;
            }

            if (ceNeedsUpdate) {
              dataToUpdate.customerExperience = ce;
            }

            await this.usersService['prisma'].tenant.update({
              where: { id: req.user.tenantId },
              data: dataToUpdate,
            });
          }
        } catch (error: any) {
          if (error.code === 'P2002') {
            throw new ConflictException(
              'Workspace URL (subdomain) is already taken. Please choose another name.',
            );
          }
          new Logger(AuthController.name).warn(
            `Could not update tenant name: ${error}`,
          );
        }
      }
      // Workspace creation removed — Tenant is the single root entity
      // companyName is already updated on the Tenant above
    }

    if (
      !req.user.personalSettings?.onboardingCompleted &&
      body.onboardingCompleted === true &&
      req.user.tenantId
    ) {
      try {
        const trialPlan = await this.usersService['prisma'].plan.findFirst({
          where: { type: 'trial', active: true },
          orderBy: { createdAt: 'desc' },
        });

        if (trialPlan) {
          await this.subscriptionService.startFreeTrial(
            req.user.tenantId,
            trialPlan.id,
            trialPlan.trialDays || 14,
          );
          new Logger(AuthController.name).log(
            `Automatically started trial plan for tenant ${req.user.tenantId} upon onboarding completion.`,
          );
        } else {
          // Fallback to first available active plan if no specific trial plan exists
          const fallbackPlan = await this.usersService['prisma'].plan.findFirst(
            {
              where: { active: true },
              orderBy: { createdAt: 'asc' },
            },
          );
          if (fallbackPlan) {
            await this.subscriptionService.startFreeTrial(
              req.user.tenantId,
              fallbackPlan.id,
              fallbackPlan.trialDays || 14,
            );
            new Logger(AuthController.name).log(
              `Automatically started fallback plan for tenant ${req.user.tenantId} upon onboarding completion.`,
            );
          }
        }
      } catch (err) {
        // The workspace already has (or had) a subscription, e.g. onboarding
        // provisioned one. That is expected, not a failure.
        if (err instanceof BillingException) {
          new Logger(AuthController.name).log(
            `No trial started for tenant ${req.user.tenantId}: ${err.message}`,
          );
        } else {
          new Logger(AuthController.name).error(
            `Failed to start free trial for tenant ${req.user.tenantId} on onboarding completion`,
            err,
          );
        }
      }
    }

    return { success: true, user: toPublicUser(updatedUser) };
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('switch-tenant')
  async switchTenant(
    @Req() req: any,
    @Body() body: SwitchTenantDto,
    @Res({ passthrough: true }) res: any,
  ) {
    const isSuperAdmin =
      req.user.role === 'SUPER_ADMIN' ||
      (process.env.SUPER_ADMIN_EMAIL &&
        req.user.email?.toLowerCase() ===
          process.env.SUPER_ADMIN_EMAIL.toLowerCase());

    if (!isSuperAdmin) {
      throw new UnauthorizedException('Only Super Admin can switch tenants');
    }

    const tenant = await this.usersService['prisma'].tenant.findUnique({
      where: { id: body.tenantId },
    });
    if (!tenant) {
      throw new BadRequestException('Tenant not found');
    }

    const updatedUser = await this.usersService['prisma'].user.update({
      where: { id: req.user.userId || req.user.sub },
      data: { tenantId: body.tenantId },
    });

    const { access_token } = await this.authService.login(
      updatedUser,
      req.ip,
      req.headers['user-agent'],
    );

    res.cookie('token', access_token, {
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

    return {
      success: true,
      access_token,
      tenant,
      user: toPublicUser(updatedUser),
    };
  }

  @Get('invite-preview/:code')
  previewInvite(@Param('code') code: string) {
    return this.authService.previewInvite(code);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('join-with-invite')
  async joinWithInvite(
    @Req() req: any,
    @Body() body: InviteCodeDto,
    @Res({ passthrough: true }) res: any,
  ) {
    const result = await this.authService.joinWithInvite(
      req.user.userId || req.user.sub,
      body.inviteCode,
    );
    // Re-issue JWT with correct tenantId and role
    const user = await this.usersService['prisma'].user.findUnique({
      where: { id: req.user.userId || req.user.sub },
    });
    const { access_token } = await this.authService.login(
      user,
      req.ip,
      req.headers['user-agent'],
    );
    res.cookie('token', access_token, {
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
    return {
      success: true,
      access_token,
      tenantId: result.tenantId,
      role: result.role,
    };
  }

  @UseGuards(ThrottlerGuard)
  @Post('forgot-password')
  async forgotPassword(@Body() body: EmailOnlyDto) {
    const user = await this.usersService.findOneByEmail(body.email);
    if (!user) {
      // The user specifically requested to be prompted if the email is not in userbase.
      throw new UnauthorizedException('No account found with this email.');
    }
    await this.authService.generateAndSendOTP(body.email, 'reset');
    return { success: true, message: 'Password reset OTP sent.' };
  }

  @UseGuards(ThrottlerGuard)
  @Post('reset-password')
  async resetPassword(@Body() body: ResetPasswordDto) {
    // This will throw if OTP is invalid/expired
    await this.authService.verifyOTP(body.email, body.otp, 'reset');

    // Once verified, we can update the password
    const user = await this.usersService.findOneByEmail(body.email);
    if (!user) throw new UnauthorizedException('User not found');

    const bcrypt = require('bcrypt');
    const hashedPassword = await bcrypt.hash(body.password, 10);

    await this.usersService['prisma'].user.update({
      where: { id: user.id },
      data: { password: hashedPassword },
    });

    return { success: true, message: 'Password reset successfully' };
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('change-password')
  async changePassword(
    @Req() req: AuthenticatedRequest,
    @Body() body: ChangePasswordDto,
  ) {
    const userId =
      (req.user as any)?.id ||
      (req.user as any)?.userId ||
      (req.user as any)?.sub;
    if (!userId) throw new UnauthorizedException();
    if (!body.newPassword || body.newPassword.length < 8) {
      throw new BadRequestException(
        'New password must be at least 8 characters.',
      );
    }
    const user = await this.usersService.findOneById(userId);
    if (!user) throw new UnauthorizedException('User not found');
    const bcrypt = require('bcrypt');
    if (user.password) {
      if (!body.currentPassword) {
        throw new BadRequestException('Current password is required.');
      }
      const match = await bcrypt.compare(body.currentPassword, user.password);
      if (!match)
        throw new BadRequestException('Current password does not match.');
    }
    const hashedPassword = await bcrypt.hash(body.newPassword, 10);
    await this.usersService.updatePassword(user.id, hashedPassword);
    return { success: true, message: 'Password updated successfully' };
  }
}

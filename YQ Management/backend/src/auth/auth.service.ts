import { isInvitableRole } from './assignable-role.util';
import { OtpAttemptLimiter } from './otp-attempt-limiter';
import {
  Injectable,
  UnauthorizedException,
  Logger,
  InternalServerErrorException,
  BadRequestException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { encryptFields } from '../crypto/field-crypto';
import { Role } from '@prisma/client';
import { RedisService } from '../redis/redis.service';
import { parseUserAgent } from './utils/user-agent.util';
import { isPasswordLoginBlocked } from '../sso/sso-policy.util';

const PRISTINE_TENANT_SELECT = {
  name: true,
  subdomain: true,
  _count: {
    select: {
      users: true,
      locations: true,
      services: true,
      visits: true,
      customers: true,
      bookingPayments: true,
      queues: true,
      staffMembers: true,
    },
  },
} as const;

/** True for the empty placeholder business made at signup. */
export function isPristineTenant(t: {
  name: string;
  subdomain: string;
  _count: Record<string, number>;
}): boolean {
  return (
    t.name === 'My Company' &&
    t.subdomain.startsWith('tenant-') &&
    Object.values(t._count).every((n) => n === 0)
  );
}

// Matches the JWT lifetime set in auth.module.ts.
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private emailService: EmailService,
    private prisma: PrismaService,
    private redisService: RedisService,
  ) {}

  private get otpAttempts() {
    return new OtpAttemptLimiter(this.redisService.client);
  }

  /** Signs the user out everywhere, except the session that asked for it. */
  async revokeSessions(userId: string, exceptToken?: string | null) {
    const sessions = await this.prisma.userSession.findMany({
      where: {
        userId,
        isRevoked: false,
        ...(exceptToken ? { token: { not: exceptToken } } : {}),
      },
      select: { id: true, token: true },
    });
    for (const session of sessions) {
      const decoded = this.jwtService.decode<{ jti?: string } | null>(
        session.token,
      );
      if (decoded?.jti) {
        await this.redisService.client.set(
          `blocklist:${decoded.jti}`,
          '1',
          'EX',
          SESSION_TTL_SECONDS,
        );
      }
    }
    await this.prisma.userSession.updateMany({
      where: { id: { in: sessions.map((s) => s.id) } },
      data: { isRevoked: true },
    });
    return sessions.length;
  }

  private generateOTP(): string {
    if (process.env.TEST_MODE === 'true') {
      return '000000';
    }
    return crypto.randomInt(100000, 1000000).toString();
  }

  /**
   * Refuses password / Google login when the user's tenant enforces SSO.
   * OWNER (and SUPER_ADMIN) keep password login as break-glass.
   */
  async assertPasswordLoginAllowed(user: {
    tenantId?: string | null;
    role?: string;
  }) {
    if (!user.tenantId) return;
    const conn = await this.prisma.ssoConnection.findUnique({
      where: { tenantId: user.tenantId },
      select: { enabled: true, enforce: true },
    });
    if (isPasswordLoginBlocked(conn, user.role)) {
      throw new UnauthorizedException('SSO_REQUIRED');
    }
  }

  async validateUser(email: string, pass: string): Promise<any> {
    const user = await this.usersService.findOneByEmail(email);
    if (!user) return null;

    if (!user.password && user.googleId) {
      throw new UnauthorizedException('ACCOUNT_LINKED_GOOGLE');
    }

    if (user.password && (await bcrypt.compare(pass, user.password))) {
      await this.assertPasswordLoginAllowed(user);
      const { password, ...result } = user;
      return result;
    }
    return null;
  }

  async generateAndSendOTP(
    email: string,
    purpose: 'signup' | 'login' | 'reset',
  ) {
    const otp = this.generateOTP();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    if (purpose === 'signup') {
      await this.redisService.client.set(
        `otp:${purpose}:${email}`,
        otp,
        'EX',
        10 * 60,
      );
    } else {
      await this.prisma.user.update({
        where: { email },
        data: { otpCode: otp, otpExpiresAt: expiresAt },
      });
    }
    await this.otpAttempts.codeIssued(purpose, email);

    try {
      await this.emailService.sendOTP(email, otp, purpose);
    } catch (error) {
      this.logger.error(`Failed to send OTP email to ${email}`, error);
    }
  }

  async verifyOTP(
    email: string,
    otp: string,
    intent: 'login' | 'signup' | 'reset' = 'login',
  ) {
    await this.otpAttempts.assertAllowed(intent, email);

    if (intent === 'signup') {
      const storedOtp = await this.redisService.client.get(
        `otp:${intent}:${email}`,
      );
      const allowHardcodedOtp = process.env.NODE_ENV !== 'production';
      const isDemoBypass =
        allowHardcodedOtp &&
        (email.endsWith('@yqbuddy.com') || email === 'sunraysdrt@gmail.com') &&
        otp === '123456';
      if (!storedOtp || storedOtp !== otp) {
        if (!isDemoBypass) {
          await this.otpAttempts.recordFailure(intent, email);
          throw new UnauthorizedException('Invalid or expired OTP');
        }
      }
      await this.otpAttempts.clear(intent, email);
      await this.redisService.client.del(`otp:${intent}:${email}`);
      return null;
    }

    const user = await this.usersService.findOneByEmail(email);
    const allowDemoBypass = process.env.NODE_ENV !== 'production';
    const isDemoBypass =
      allowDemoBypass &&
      (Boolean(user?.isDemo) || email.endsWith('@yqbuddy.com')) &&
      (otp === '123456' || otp === '000000');

    if (
      !user ||
      ((!user.otpCode || user.otpCode !== otp) && !isDemoBypass) ||
      ((!user.otpExpiresAt || user.otpExpiresAt < new Date()) && !isDemoBypass)
    ) {
      await this.otpAttempts.recordFailure(intent, email);
      throw new UnauthorizedException('Invalid or expired OTP');
    }

    await this.otpAttempts.clear(intent, email);
    await this.prisma.user.update({
      where: { email },
      data: { otpCode: null, otpExpiresAt: null },
    });

    if (intent === 'login') {
      this.emailService
        .sendLoginNotification(email)
        .catch((err) =>
          this.logger.error(
            `Failed to send login notification to ${email}`,
            err,
          ),
        );
    }

    return user;
  }

  async validateOAuthLogin(
    email: string,
    googleId: string,
    fullName?: string,
    intent: string = 'login',
    accessToken?: string,
    refreshToken?: string,
    tokenExpiry?: Date,
  ) {
    try {
      let user = await this.usersService.findOneByEmail(email);
      let isNewUser = false;

      if (intent === 'login') {
        if (!user) {
          this.logger.log(`Google Login attempted but no account: ${email}`);
          return { _oauthError: 'NO_ACCOUNT' };
        }
        if (!user.googleId) {
          return { _oauthError: 'EMAIL_PWD_ACCOUNT' };
        }
        try {
          await this.assertPasswordLoginAllowed(user);
        } catch {
          return { _oauthError: 'SSO_REQUIRED' };
        }
        // Accounts created before the name was stored: take Google's.
        if (!user.name?.trim() && fullName) {
          user = await this.prisma.user.update({
            where: { id: user.id },
            data: { name: fullName },
          });
        }
      } else if (intent === 'signup') {
        if (user) {
          return {
            _oauthError: user.googleId
              ? 'ALREADY_LINKED_GOOGLE'
              : 'EMAIL_PWD_ACCOUNT',
          };
        }

        this.logger.log(
          `Creating tenant + user for Google SSO signup: ${email}`,
        );
        const tenantName = email.split('@')[0] + "'s Workspace";

        const tenant = await this.prisma.tenant.create({
          data: { name: tenantName, subdomain: `tenant-${Date.now()}` },
        });

        user = await this.prisma.user.create({
          data: {
            email,
            googleId,
            role: 'OWNER',
            tenantId: tenant.id,
            ...(fullName ? { name: fullName } : {}),
            personalSettings: {
              theme: 'light',
              language: 'en',
              notificationsEnabled: true,
              onboardingCompleted: false,
              ...(fullName ? { fullName } : {}),
            },
          },
        });

        isNewUser = true;
      }

      const effectiveExpiry = tokenExpiry || new Date(Date.now() + 3600 * 1000);

      const canManageIntegrations =
        user?.role === 'OWNER' ||
        user?.role === 'SUPER_ADMIN' ||
        user?.role === 'ADMIN';

      if (
        user &&
        canManageIntegrations &&
        user.tenantId &&
        (accessToken || refreshToken)
      ) {
        await this.prisma.googleIntegration.upsert({
          where: {
            tenantId_email: {
              tenantId: user.tenantId,
              email,
            },
          },
          create: encryptFields('GoogleIntegration', {
            tenantId: user.tenantId,
            googleId,
            email,
            accessToken: accessToken || '',
            refreshToken,
            tokenExpiry: effectiveExpiry,
          }),
          update: encryptFields('GoogleIntegration', {
            googleId,
            tokenExpiry: effectiveExpiry,
            ...(accessToken ? { accessToken } : {}),
            ...(refreshToken ? { refreshToken } : {}),
          }),
        });
      }

      return { ...user, isNewUser };
    } catch (error) {
      this.logger.error('Error in validateOAuthLogin', error as Error);
      throw error;
    }
  }

  async linkGoogleAccount(
    userId: string,
    googleId: string,
    email: string,
    accessToken?: string,
    refreshToken?: string,
    tokenExpiry?: Date,
  ) {
    const user = await this.usersService['prisma'].user.findUnique({
      where: { id: userId },
    });
    if (!user) throw new Error('User not found');

    const effectiveExpiry = tokenExpiry || new Date(Date.now() + 3600 * 1000);

    if (
      user.role === 'OWNER' ||
      user.role === 'SUPER_ADMIN' ||
      user.role === 'ADMIN'
    ) {
      await this.prisma.googleIntegration.upsert({
        where: {
          tenantId_email: {
            tenantId: user.tenantId,
            email,
          },
        },
        create: encryptFields('GoogleIntegration', {
          tenantId: user.tenantId,
          googleId,
          email,
          accessToken: accessToken || '',
          refreshToken,
          tokenExpiry: effectiveExpiry,
        }),
        update: encryptFields('GoogleIntegration', {
          googleId,
          tokenExpiry: effectiveExpiry,
          ...(accessToken ? { accessToken } : {}),
          ...(refreshToken ? { refreshToken } : {}),
        }),
      });
    }

    // Link Google ID to the user account so they can SSO later with this account
    // ONLY if they don't already have a googleId set (e.g. they signed up with a different Google account)
    const updatedUser = user.googleId
      ? user
      : await this.prisma.user.update({
          where: { id: userId },
          data: { googleId },
        });

    return updatedUser;
  }

  async login(user: any, ip?: string, userAgent?: string) {
    const jti = require('crypto').randomUUID();
    const payload = {
      email: user.email,
      sub: user.id,
      role: user.role,
      tenantId: user.tenantId,
      personalSettings: user.personalSettings,
      allowedPages: user.allowedPages ?? [],
      allowedLocationIds: user.allowedLocationIds ?? [],
      allowedServiceIds: user.allowedServiceIds ?? [],
      jti,
    };
    const access_token = this.jwtService.sign(payload);

    try {
      // 1. Enforce max 2 concurrent active devices limit
      const MAX_ACTIVE_DEVICES = 2;
      const activeSessions = await this.prisma.userSession.findMany({
        where: {
          userId: user.id,
          isRevoked: false,
          expiresAt: { gt: new Date() },
        },
        orderBy: { lastActiveAt: 'asc' }, // oldest first
      });

      if (activeSessions.length >= MAX_ACTIVE_DEVICES) {
        const excessCount = activeSessions.length - MAX_ACTIVE_DEVICES + 1;
        const sessionsToEvict = activeSessions.slice(0, excessCount);

        for (const oldSession of sessionsToEvict) {
          await this.prisma.userSession.update({
            where: { id: oldSession.id },
            data: { isRevoked: true },
          });

          // Blocklist old session JWT in Redis
          try {
            const decoded: any = this.jwtService.decode(oldSession.token);
            if (decoded?.jti) {
              await this.redisService.client.set(
                `blocklist:${decoded.jti}`,
                '1',
                'EX',
                7 * 24 * 60 * 60,
              );
            }
          } catch {}
          this.logger.log(
            `Evicted oldest active session ${oldSession.id} for user ${user.email} (Enforcing max ${MAX_ACTIVE_DEVICES} devices limit)`,
          );
        }
      }

      // 2. Parse device info
      const parsedDevice = parseUserAgent(userAgent);

      // 3. Create new session with parsed device metadata
      await this.prisma.userSession.create({
        data: {
          userId: user.id,
          token: access_token,
          ipAddress: ip,
          userAgent: userAgent,
          deviceInfo: {
            raw: userAgent,
            browser: parsedDevice.browser,
            os: parsedDevice.os,
            deviceType: parsedDevice.deviceType,
            clientName: parsedDevice.clientName,
          },
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });
    } catch (e) {
      this.logger.error('Failed to create session record', e);
    }

    return { access_token };
  }

  async registerUser(email: string, password: string, fullName?: string) {
    // Tenant is the single root entity — no Workspace created on registration
    const tenant = await this.prisma.tenant.create({
      data: {
        name: 'My Company',
        subdomain: `tenant-${Date.now()}`,
      },
    });

    const newUser = await this.usersService.create({
      email,
      password,
      role: 'OWNER',
      tenantId: tenant.id,
      ...(fullName ? { name: fullName } : {}),
      personalSettings: {
        theme: 'light',
        language: 'en',
        notificationsEnabled: true,
        onboardingCompleted: false,
        ...(fullName ? { fullName } : {}),
      },
    });

    const user = await this.prisma.user.findUnique({
      where: { id: newUser.id },
    });
    if (!user) {
      throw new InternalServerErrorException(
        'User not found after registration',
      );
    }

    return user;
  }

  /**
   * Sign up through a team invite. The account is created in a throwaway
   * tenant (users need one), joins the inviting team, and the throwaway is
   * deleted so no empty business is left behind. An invalid or expired code
   * keeps the normal signup: the person still gets their own workspace.
   */
  async registerInvitedUser(
    email: string,
    password: string,
    fullName: string | undefined,
    inviteCode: string,
  ) {
    const user = await this.registerUser(email, password, fullName);
    try {
      await this.joinWithInvite(user.id, inviteCode);
    } catch (e) {
      this.logger.warn(
        `Invite ${inviteCode} not applied at signup: ${e?.message}`,
      );
      return user;
    }
    // The invited member has nothing to set up: skip onboarding.
    const joined = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        personalSettings: {
          ...((user.personalSettings as object) ?? {}),
          onboardingCompleted: true,
        },
      },
    });
    return joined;
  }

  /**
   * Delete a tenant only if it is the untouched placeholder made at signup:
   * default name and subdomain, no users, and nothing created inside it.
   * Returns whether it was deleted. Never throws.
   */
  async deletePristineTenant(tenantId: string | null | undefined) {
    if (!tenantId) return false;
    try {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: PRISTINE_TENANT_SELECT,
      });
      if (!tenant || !isPristineTenant(tenant)) return false;
      await this.prisma.tenant.delete({ where: { id: tenantId } });
      return true;
    } catch (e) {
      this.logger.warn(
        `Could not delete placeholder tenant ${tenantId}: ${e?.message}`,
      );
      return false;
    }
  }

  /**
   * Join an existing tenant via an invitation code.
   * Called when a new or existing user accepts a team invite.
   */
  async previewInvite(inviteCode: string) {
    const invitation = await this.prisma.invitation.findFirst({
      where: { code: inviteCode.toUpperCase(), used: false },
      include: { tenant: true },
    });

    if (!invitation) return { valid: false };
    if (invitation.expiresAt && invitation.expiresAt < new Date()) {
      return { valid: false, reason: 'EXPIRED' };
    }
    if (invitation.usedCount >= invitation.maxUses) {
      return { valid: false, reason: 'MAX_USES' };
    }

    return {
      valid: true,
      workspaceName: invitation.tenant?.name || 'A Workspace',
      role: invitation.role,
      code: invitation.code,
      email: invitation.email,
    };
  }

  async joinWithInvite(
    userId: string,
    inviteCode: string,
  ): Promise<{ tenantId: string; role: string }> {
    const invitation = await this.prisma.invitation.findFirst({
      where: { code: inviteCode.toUpperCase(), used: false },
    });

    if (!invitation)
      throw new BadRequestException('Invalid or already used invitation code');
    if (invitation.expiresAt && invitation.expiresAt < new Date()) {
      throw new BadRequestException('Invitation code has expired');
    }
    if (invitation.usedCount >= invitation.maxUses) {
      throw new BadRequestException('Invitation has reached its maximum uses');
    }
    // Last line of defence: an old or tampered row must not grant ownership or
    // platform access, whatever created it.
    if (!isInvitableRole(invitation.role)) {
      this.logger.error(
        `Refused invitation ${invitation.id} carrying role ${invitation.role}`,
      );
      throw new BadRequestException('This invitation is not valid.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException('User not found');

    if (
      invitation.email &&
      invitation.email.toLowerCase() !== user.email.toLowerCase()
    ) {
      throw new BadRequestException(
        `This invitation is intended for ${invitation.email}. Please login with that email address.`,
      );
    }

    if (user.tenantId === invitation.tenantId) {
      throw new BadRequestException('You are already a member of this team');
    }

    // Joining swaps the person's team. An owner of a real workspace must not
    // lose it to a link: only the empty signup placeholder may be replaced.
    if (user.role === 'OWNER' && user.tenantId) {
      const own = await this.prisma.tenant.findUnique({
        where: { id: user.tenantId },
        select: PRISTINE_TENANT_SELECT,
      });
      // Their own tenant counts one user: themselves.
      if (
        own &&
        !isPristineTenant({
          ...own,
          _count: { ...own._count, users: own._count.users - 1 },
        })
      ) {
        throw new BadRequestException(
          'You own a workspace with data. Transfer or delete it before joining another team.',
        );
      }
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        tenantId: invitation.tenantId,
        role: invitation.role,
        allowedLocationIds: invitation.allowedLocationIds,
        allowedServiceIds: invitation.allowedServiceIds,
        allowedPages: invitation.allowedPages,
      },
    });

    // If joining as on-ground STAFF, link or create their Staff record
    if (invitation.role === 'STAFF') {
      try {
        const existingStaff = await this.prisma.staff.findFirst({
          where: {
            tenantId: invitation.tenantId,
            OR: [
              ...(user.email ? [{ email: user.email }] : []),
              { userId: user.id },
            ],
          },
        });
        if (existingStaff) {
          await this.prisma.staff.update({
            where: { id: existingStaff.id },
            data: {
              userId: user.id,
              ...(user.email ? { email: user.email } : {}),
              status: 'ACTIVE',
            },
          });
        } else {
          await this.prisma.staff.create({
            data: {
              tenantId: invitation.tenantId,
              userId: user.id,
              name:
                user.name ||
                (user.email ? user.email.split('@')[0] : 'Staff Specialist'),
              email: user.email || null,
              title: 'Staff Specialist',
              status: 'ACTIVE',
              ...(invitation.allowedLocationIds?.[0]
                ? { locationId: invitation.allowedLocationIds[0] }
                : {}),
              ...(invitation.allowedServiceIds &&
              invitation.allowedServiceIds.length > 0
                ? {
                    services: {
                      connect: invitation.allowedServiceIds.map((id) => ({
                        id,
                      })),
                    },
                  }
                : {}),
            },
          });
        }
      } catch (staffErr) {
        this.logger.warn(
          `Could not link staff record on invite join: ${staffErr?.message}`,
        );
      }
    }

    const newCount = invitation.usedCount + 1;
    await this.prisma.invitation.update({
      where: { id: invitation.id },
      data: {
        usedCount: newCount,
        used: newCount >= invitation.maxUses,
        usedAt: newCount >= invitation.maxUses ? new Date() : undefined,
      },
    });

    // The business made for them at signup is empty: don't leave it behind.
    await this.deletePristineTenant(user.tenantId);

    this.logger.log(
      `User ${userId} joined tenant ${invitation.tenantId} via invite ${inviteCode}`,
    );
    return { tenantId: invitation.tenantId, role: invitation.role };
  }
}

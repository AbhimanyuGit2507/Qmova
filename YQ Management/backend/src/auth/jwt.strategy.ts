import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../redis/redis.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  FULL_ACCESS_ROLES,
  resolveBranchScope,
} from '../membership/branch-scope.util';
import { deskScope } from '../membership/desk-scope';

const DESK_OPTIONAL_GRANTS = [
  'flow:revert',
  'flow:redeem',
  'payments:record',
  // A shared desk link never reads patient records on a job title alone.
  'clinical:read',
  'clinical:write',
];

function jtiOf(token: string): string | undefined {
  try {
    const body = Buffer.from(token.split('.')[1], 'base64url').toString();
    return (JSON.parse(body) as { jti?: string }).jti;
  } catch {
    return undefined;
  }
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private redisService: RedisService,
    private prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: any) => {
          let token = null;
          if (request && request.cookies) {
            token = request.cookies['token'];
          }
          return token || ExtractJwt.fromAuthHeaderAsBearerToken()(request);
        },
      ]),
      ignoreExpiration: false,
      secretOrKey:
        configService.get<string>('JWT_SECRET') || 'yq-queue-super-secret-key',
    });
  }

  /** Redis answers first. While it is away, the saved sessions do. */
  private async isSignedOut(payload: { jti: string; sub?: string }) {
    try {
      return Boolean(
        await this.redisService.client.get(`blocklist:${payload.jti}`),
      );
    } catch {
      const ended = await this.prisma.userSession.findMany({
        where: {
          userId: payload.sub ?? '',
          isRevoked: true,
          expiresAt: { gt: new Date() },
        },
        select: { token: true },
      });
      return ended.some((session) => jtiOf(session.token) === payload.jti);
    }
  }

  async validate(payload: any) {
    if (payload.jti && (await this.isSignedOut(payload))) {
      throw new UnauthorizedException('Session expired');
    }

    if (payload.isDeskToken) {
      const staff = await this.prisma.staff.findUnique({
        where: { id: payload.staffId },
        omit: { deskToken: false },
        include: {
          services: { select: { id: true } },
        },
      });

      if (!staff || !staff.deskToken || staff.deskToken !== payload.deskToken) {
        throw new UnauthorizedException(
          'Desk token is invalid or has been revoked',
        );
      }

      const branchScope = await deskScope(this.prisma, staff);
      if (!branchScope) {
        throw new UnauthorizedException('Your access has been suspended');
      }

      const linkedUser = staff.userId
        ? await this.prisma.user.findUnique({
            where: { id: staff.userId },
            select: { tenantId: true, allowedPages: true },
          })
        : null;
      const linkedGrants =
        linkedUser?.tenantId === staff.tenantId
          ? (linkedUser.allowedPages || []).filter((p) =>
              DESK_OPTIONAL_GRANTS.includes(p),
            )
          : [];

      return {
        userId: staff.id,
        sub: staff.id,
        staffId: staff.id,
        email: staff.email || `${staff.id}@desk.qmova.local`,
        role: 'STAFF',
        tenantId: staff.tenantId,
        isDeskToken: true,
        // Desk tablets can always advance/skip steps. Riskier actions
        // (revert, redeem, recording payments) only carry over when the
        // linked user account was explicitly granted them.
        allowedPages: [
          'my-desk',
          'service-desk',
          'flow:advance',
          'flow:skip',
          ...linkedGrants,
        ],
        branchScope,
        allowedLocationIds: branchScope.locationIds,
        allowedServiceIds: staff.services.map((s) => s.id),
      };
    }

    if (payload.sub) {
      // Without Redis the check below still refuses a removed account.
      const isUserBlocked = await this.redisService.client
        .get(`blocklist_user:${payload.sub}`)
        .catch(() => null);
      if (isUserBlocked) {
        throw new UnauthorizedException('Access revoked');
      }

      // Verify user still exists in database to prevent orphaned JWT errors
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          role: true,
          tenantId: true,
          allowedPages: true,
          allowedLocationIds: true,
          allowedServiceIds: true,
          memberships: {
            select: {
              tenantId: true,
              role: true,
              scope: true,
              locationIds: true,
              serviceIds: true,
              status: true,
            },
          },
        },
      });

      if (!user) {
        throw new UnauthorizedException('User no longer exists');
      }

      // Throttled update of lastActiveAt in userSession (at most once every 5 minutes per session)
      if (payload.jti) {
        const touchKey = `session_touch:${payload.sub}:${payload.jti}`;
        this.redisService.client
          .set(touchKey, '1', 'EX', 300, 'NX')
          .then((res) => {
            if (res) {
              this.prisma.userSession
                .updateMany({
                  where: { userId: payload.sub, isRevoked: false },
                  data: { lastActiveAt: new Date() },
                })
                .catch(() => {});
            }
          })
          .catch(() => {});
      }

      // Sync role, tenantId and allowed scopes from DB in case they were updated
      payload.role = user.role;
      payload.tenantId = user.tenantId;
      if (user.allowedPages) payload.allowedPages = user.allowedPages;
      if (user.allowedLocationIds)
        payload.allowedLocationIds = user.allowedLocationIds;
      if (user.allowedServiceIds)
        payload.allowedServiceIds = user.allowedServiceIds;

      // Branch scope: the Membership (when there is one) wins over the legacy
      // allowed* columns, which stay as the fallback and as the fields the
      // existing role checks read.
      const membership =
        (user.memberships ?? []).find((m) => m.tenantId === user.tenantId) ??
        null;
      if (membership?.status === 'SUSPENDED' && user.role !== 'SUPER_ADMIN') {
        throw new UnauthorizedException('Your access has been suspended');
      }
      let branchScope = resolveBranchScope({
        role: user.role,
        allowedLocationIds: user.allowedLocationIds,
        allowedServiceIds: user.allowedServiceIds,
        membership,
      });
      if (membership) {
        payload.allowedLocationIds = branchScope.all
          ? []
          : branchScope.locationIds;
        payload.allowedServiceIds = branchScope.serviceIds;
      }

      let linkedStaffId: string | null = null;
      let linkedDeskToken: string | null = null;
      let jobTitle: string | null = null;
      let skills: string[] = [];
      if (user.role === 'STAFF') {
        const staff = await this.prisma.staff.findFirst({
          where: {
            tenantId: user.tenantId,
            OR: [
              { userId: user.id },
              ...(payload.email ? [{ email: payload.email }] : []),
            ],
          },
          omit: { deskToken: false },
          include: { services: { select: { id: true } } },
        });
        if (staff) {
          linkedStaffId = staff.id;
          linkedDeskToken = staff.deskToken;
          jobTitle = staff.title;
          skills = staff.skills ?? [];
          // Only for someone without a limit of their own: an empty choice of
          // branches stays empty.
          if (branchScope.all && staff.locationId) {
            payload.allowedLocationIds = [staff.locationId];
          }
          if (
            (!payload.allowedServiceIds ||
              payload.allowedServiceIds.length === 0) &&
            staff.services?.length
          ) {
            payload.allowedServiceIds = staff.services.map((s) => s.id);
          }
        }
      }

      // A desk-linked staff profile keeps its legacy single-branch restriction.
      if (
        branchScope.all &&
        !FULL_ACCESS_ROLES.includes(user.role) &&
        payload.allowedLocationIds?.length
      ) {
        branchScope = {
          ...branchScope,
          all: false,
          locationIds: payload.allowedLocationIds,
        };
      }

      return {
        id: payload.sub,
        userId: payload.sub,
        sub: payload.sub,
        branchScope,
        staffId: linkedStaffId || undefined,
        deskToken: linkedDeskToken || undefined,
        jobTitle: jobTitle || undefined,
        skills,
        email: payload.email,
        role: payload.role,
        tenantId: payload.tenantId,
        personalSettings: payload.personalSettings,
        allowedPages: payload.allowedPages ?? [],
        allowedLocationIds: payload.allowedLocationIds ?? [],
        allowedServiceIds: payload.allowedServiceIds ?? [],
        jti: payload.jti,
      };
    }

    return {
      id: payload.sub,
      userId: payload.sub,
      sub: payload.sub,
      email: payload.email,
      role: payload.role,
      tenantId: payload.tenantId,
      personalSettings: payload.personalSettings,
      allowedPages: payload.allowedPages ?? [],
      allowedLocationIds: payload.allowedLocationIds ?? [],
      allowedServiceIds: payload.allowedServiceIds ?? [],
      jti: payload.jti,
    };
  }
}

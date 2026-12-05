import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AuditService } from '../audit/audit.service';
import { UpdateMembershipDto } from './dto/membership.dto';
import { FULL_ACCESS_ROLES, resolveBranchScope } from './branch-scope.util';

export interface MembershipActor {
  userId: string;
  role: string;
  tenantId: string;
}

const MEMBER_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  phone: true,
} as const;

@Injectable()
export class MembershipService {
  private readonly logger = new Logger(MembershipService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
  ) {}

  /** Members created before the Membership table existed (or through legacy paths) get one lazily. */
  async ensureBackfill(tenantId: string): Promise<void> {
    const missing = await this.prisma.user.findMany({
      where: { tenantId, memberships: { none: { tenantId } } },
      select: {
        id: true,
        role: true,
        allowedLocationIds: true,
        allowedServiceIds: true,
      },
    });
    if (missing.length === 0) return;
    await this.prisma.membership.createMany({
      data: missing.map((u) => {
        const full = FULL_ACCESS_ROLES.includes(u.role);
        const locs = Array.from(new Set(u.allowedLocationIds ?? []));
        const selected = !full && locs.length > 0;
        return {
          userId: u.id,
          tenantId,
          role: u.role,
          scope: selected ? 'SELECTED' : 'ALL_BRANCHES',
          locationIds: selected ? locs : [],
          serviceIds: u.allowedServiceIds ?? [],
        } as const;
      }) as any,
      skipDuplicates: true,
    });
  }

  async list(tenantId: string, actor?: Pick<MembershipActor, 'userId'>) {
    await this.ensureBackfill(tenantId);
    const rows = await this.prisma.membership.findMany({
      where: { tenantId },
      include: { user: { select: MEMBER_USER_SELECT } },
      orderBy: [{ createdAt: 'asc' }],
    });
    return rows.map((m) => this.toDto(m, actor?.userId));
  }

  /** The caller's own effective scope. */
  async getMine(user: {
    userId: string;
    role: string;
    tenantId: string;
    allowedLocationIds?: string[];
    allowedServiceIds?: string[];
    branchScope?: unknown;
  }) {
    const membership = await this.prisma.membership.findUnique({
      where: {
        userId_tenantId: { userId: user.userId, tenantId: user.tenantId },
      },
    });
    const scope = resolveBranchScope({
      role: user.role,
      allowedLocationIds: user.allowedLocationIds,
      allowedServiceIds: user.allowedServiceIds,
      membership,
    });
    return {
      role: user.role,
      status: membership?.status ?? 'ACTIVE',
      allBranches: scope.all,
      locationIds: scope.locationIds,
      serviceIds: scope.serviceIds,
      source: scope.source,
    };
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateMembershipDto,
    actor: MembershipActor,
  ) {
    const target = await this.getTarget(tenantId, id);
    this.assertCanManage(actor, target, dto.role);

    const nextRole = dto.role ?? target.role;
    const full = FULL_ACCESS_ROLES.includes(nextRole);

    let scope = dto.scope ?? target.scope;
    let locationIds = dto.locationIds ?? target.locationIds;
    if (full) {
      scope = 'ALL_BRANCHES';
    }
    if (scope === 'ALL_BRANCHES') {
      locationIds = [];
    } else {
      locationIds = Array.from(new Set(locationIds));
      if (locationIds.length === 0) {
        throw new BadRequestException(
          'Select at least one branch, or give access to all branches.',
        );
      }
      await this.assertLocationsBelongToTenant(tenantId, locationIds);
    }
    const serviceIds = dto.serviceIds
      ? Array.from(new Set(dto.serviceIds))
      : target.serviceIds;

    if (
      target.role === 'OWNER' &&
      target.status === 'ACTIVE' &&
      nextRole !== 'OWNER'
    ) {
      await this.assertNotLastOwner(tenantId);
    }

    const [updated] = await this.prisma.$transaction([
      this.prisma.membership.update({
        where: { id },
        data: { role: nextRole as any, scope, locationIds, serviceIds },
        include: { user: { select: MEMBER_USER_SELECT } },
      }),
      // Existing guards and screens still read the legacy columns.
      this.prisma.user.update({
        where: { id: target.userId },
        data: {
          role: nextRole as any,
          allowedLocationIds: locationIds,
          allowedServiceIds: serviceIds,
        },
        select: { id: true },
      }),
    ]);

    await this.audit.log(
      actor.userId,
      tenantId,
      null,
      target.role !== nextRole
        ? 'MEMBERSHIP_ROLE_CHANGED'
        : 'MEMBERSHIP_BRANCHES_CHANGED',
      'Membership',
      id,
      null,
      null,
      null,
      null,
      {
        memberUserId: target.userId,
        before: this.snapshot(target),
        after: { role: nextRole, scope, locationIds, serviceIds },
      },
    );
    return this.toDto(updated, actor.userId);
  }

  async suspend(tenantId: string, id: string, actor: MembershipActor) {
    const target = await this.getTarget(tenantId, id);
    this.assertCanManage(actor, target);
    if (target.userId === actor.userId) {
      throw new BadRequestException('You cannot suspend yourself.');
    }
    if (target.status === 'SUSPENDED') {
      return this.toDto(target, actor.userId);
    }
    if (target.role === 'OWNER') {
      await this.assertNotLastOwner(tenantId);
    }
    const updated = await this.prisma.membership.update({
      where: { id },
      data: { status: 'SUSPENDED' },
      include: { user: { select: MEMBER_USER_SELECT } },
    });
    await this.audit.log(
      actor.userId,
      tenantId,
      null,
      'MEMBERSHIP_SUSPENDED',
      'Membership',
      id,
      null,
      null,
      null,
      null,
      { memberUserId: target.userId, role: target.role },
    );
    return this.toDto(updated, actor.userId);
  }

  async reactivate(tenantId: string, id: string, actor: MembershipActor) {
    const target = await this.getTarget(tenantId, id);
    this.assertCanManage(actor, target);
    if (target.status === 'ACTIVE') {
      return this.toDto(target, actor.userId);
    }
    const updated = await this.prisma.membership.update({
      where: { id },
      data: { status: 'ACTIVE' },
      include: { user: { select: MEMBER_USER_SELECT } },
    });
    await this.audit.log(
      actor.userId,
      tenantId,
      null,
      'MEMBERSHIP_REACTIVATED',
      'Membership',
      id,
      null,
      null,
      null,
      null,
      { memberUserId: target.userId, role: target.role },
    );
    return this.toDto(updated, actor.userId);
  }

  /**
   * Remove a person from the organisation. A user belongs to exactly one
   * tenant today, so this mirrors the Team page's removal: the staff profile
   * and the account go, and the session is blocklisted.
   */
  async remove(tenantId: string, id: string, actor: MembershipActor) {
    const target = await this.getTarget(tenantId, id);
    this.assertCanManage(actor, target);
    if (target.userId === actor.userId) {
      throw new BadRequestException('You cannot remove yourself.');
    }
    if (target.role === 'OWNER' && target.status === 'ACTIVE') {
      await this.assertNotLastOwner(tenantId);
    }

    try {
      await this.prisma.staff.deleteMany({
        where: { tenantId, userId: target.userId },
      });
      await this.prisma.user.delete({ where: { id: target.userId } });
    } catch (err) {
      this.logger.warn(
        `Could not remove member ${target.userId}: ${(err as Error).message}`,
      );
      throw new BadRequestException(
        'This member has linked records and cannot be removed. Suspend them instead.',
      );
    }

    await this.redis.client
      .set(`blocklist_user:${target.userId}`, '1', 'EX', 7 * 24 * 60 * 60)
      .catch(() => undefined);

    await this.audit.log(
      actor.userId,
      tenantId,
      null,
      'MEMBERSHIP_REMOVED',
      'Membership',
      id,
      null,
      null,
      null,
      null,
      {
        memberUserId: target.userId,
        email: target.user?.email,
        role: target.role,
      },
    );
    return { success: true };
  }

  // ---- helpers -----------------------------------------------------------

  /** Throws when removing/demoting/suspending would leave the org with no active owner. */
  async assertNotLastOwner(tenantId: string): Promise<void> {
    const owners = await this.prisma.membership.count({
      where: { tenantId, role: 'OWNER', status: 'ACTIVE' },
    });
    if (owners <= 1) {
      throw new BadRequestException(
        'This is the only owner. Make another member an owner first.',
      );
    }
  }

  /** Admins manage everyone except owners, and cannot mint owners. */
  assertCanManage(
    actor: MembershipActor,
    target: { role: string; userId: string },
    newRole?: string,
  ): void {
    if (actor.role === 'SUPER_ADMIN') return;
    if (target.role === 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'Platform administrators cannot be managed.',
      );
    }
    if (actor.role === 'OWNER') return;
    if (actor.role !== 'ADMIN') {
      throw new ForbiddenException(
        'Only owners and admins can manage members.',
      );
    }
    if (target.role === 'OWNER' || newRole === 'OWNER') {
      throw new ForbiddenException('Only an owner can manage owners.');
    }
  }

  private async getTarget(tenantId: string, id: string) {
    const target = await this.prisma.membership.findFirst({
      where: { id, tenantId },
      include: { user: { select: MEMBER_USER_SELECT } },
    });
    if (!target) throw new NotFoundException('Member not found.');
    return target;
  }

  private async assertLocationsBelongToTenant(
    tenantId: string,
    ids: string[],
  ): Promise<void> {
    const found = await this.prisma.location.findMany({
      where: { tenantId, id: { in: ids } },
      select: { id: true },
    });
    if (found.length !== ids.length) {
      throw new BadRequestException('One or more branches do not exist.');
    }
  }

  private snapshot(m: {
    role: string;
    scope: string;
    locationIds: string[];
    serviceIds: string[];
  }) {
    return {
      role: m.role,
      scope: m.scope,
      locationIds: m.locationIds,
      serviceIds: m.serviceIds,
    };
  }

  private toDto(
    m: {
      id: string;
      userId: string;
      role: string;
      scope: string;
      locationIds: string[];
      serviceIds: string[];
      status: string;
      invitedBy: string | null;
      createdAt: Date;
      user?: {
        id: string;
        email: string;
        name: string | null;
        phone: string | null;
      } | null;
    },
    currentUserId?: string,
  ) {
    return {
      id: m.id,
      userId: m.userId,
      name: m.user?.name ?? null,
      email: m.user?.email ?? null,
      phone: m.user?.phone ?? null,
      role: m.role,
      scope: m.scope,
      locationIds: m.locationIds,
      serviceIds: m.serviceIds,
      status: m.status,
      invitedBy: m.invitedBy,
      createdAt: m.createdAt,
      isSelf: !!currentUserId && m.userId === currentUserId,
    };
  }
}

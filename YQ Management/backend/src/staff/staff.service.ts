import { DEFAULT_JOB_TITLE, type Week } from '@yq/shared';
import { Prisma } from '@prisma/client';
import { checkHours, worksOn } from '../service/service-hours';
import {
  Injectable,
  Optional,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { assertTenantOwns } from '../common/tenant-ownership';
import { randomBytes } from 'crypto';

import { JwtService } from '@nestjs/jwt';
import {
  hasClinicalAccess,
  holdsClinicalGrant,
  isClinicalJob,
  type ClinicalCaller,
} from '../auth/clinical-access.util';
import { RealtimeBus } from '../events/realtime.bus';
import { SubscriptionService } from '../subscription/subscription.service';
import {
  assertMayChange,
  branchToSave,
  coversBranches,
  scopeWhere,
  type BranchScopedUser,
} from '../membership/branch-scope.util';

type Viewer = ClinicalCaller & BranchScopedUser;

/** A desk link opens the branch of the profile, or every branch without one. */
const mayOpenDesk = (viewer: Viewer, desk: { locationId?: string | null }) =>
  coversBranches(viewer, desk.locationId ? [desk.locationId] : []);

interface ExceptionDate {
  date: string; // "2026-12-25"
  reason?: string; // "Christmas"
  allDay?: boolean;
  startTime?: string;
  endTime?: string;
}

interface CreateProviderDto {
  name: string;
  title?: string;
  skills?: string[];
  email?: string;
  phone?: string;
  bio?: string;
  avatarUrl?: string;
  color?: string;
  locationId?: string;
  userId?: string;
  capacity?: number;
  status?: string;
  deskToken?: string;
  /** Opening blocks per day, like a branch. Null follows the branch. */
  weeklySchedule?: Partial<Week> | null;
  exceptionDates?: ExceptionDate[];
  serviceIds?: string[];
}

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly subscriptionService: SubscriptionService,
    @Optional() private readonly realtime?: RealtimeBus,
  ) {}

  private async assertServiceIdsOwned(tenantId: string, serviceIds?: string[]) {
    if (!serviceIds || serviceIds.length === 0) return;
    const unique = [...new Set(serviceIds)];
    const owned = await this.prisma.service.count({
      where: { id: { in: unique }, tenantId },
    });
    if (owned !== unique.length) {
      throw new NotFoundException(
        'One or more services do not belong to this workspace',
      );
    }
  }

  /** Ids from `userIds` whose desk link would open patient records. */
  private async clinicalUserIds(
    tenantId: string,
    userIds: Array<string | null | undefined>,
  ): Promise<Set<string>> {
    const ids = userIds.filter((id): id is string => !!id);
    if (!ids.length) return new Set();
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids }, tenantId },
      select: { id: true, allowedPages: true },
    });
    return new Set(
      users.filter((u) => holdsClinicalGrant(u.allowedPages)).map((u) => u.id),
    );
  }

  /**
   * A clinical job title opens patient records, so only someone who may write
   * them can give one, or change whose account such a profile belongs to.
   */
  private assertMayGiveJob(
    viewer: Viewer,
    ...jobs: Array<{ title?: string | null; skills?: string[] | null }>
  ) {
    if (jobs.some(isClinicalJob) && !hasClinicalAccess(viewer, 'write')) {
      throw new ForbiddenException(
        'This job title gives access to patient records. Ask an owner or admin.',
      );
    }
  }

  async create(tenantId: string, dto: CreateProviderDto, viewer: Viewer) {
    this.assertMayGiveJob(viewer, dto);
    if (
      (await this.clinicalUserIds(tenantId, [dto.userId])).size &&
      !hasClinicalAccess(viewer, 'write')
    ) {
      throw new ForbiddenException(
        'This person can open patient records. Ask an owner or admin.',
      );
    }
    const currentStaffCount = await this.prisma.staff.count({
      where: { tenantId },
    });
    await this.subscriptionService.checkLimit(
      tenantId,
      'staff',
      currentStaffCount,
    );

    const { serviceIds, weeklySchedule, exceptionDates, ...given } = dto;
    given.locationId = branchToSave(viewer, given.locationId);
    checkHours(weeklySchedule);
    await assertTenantOwns(this.prisma, tenantId, given);
    await this.assertServiceIdsOwned(tenantId, serviceIds);
    const { deskToken: _ignored, ...rest } = given;
    void _ignored;
    const deskToken = randomBytes(24).toString('hex');

    const provider = await this.prisma.staff.create({
      data: {
        ...rest,
        tenantId,
        deskToken,
        weeklySchedule: weeklySchedule ?? undefined,
        exceptionDates: exceptionDates ? (exceptionDates as any) : undefined,
        ...(serviceIds && serviceIds.length > 0
          ? {
              services: {
                connect: serviceIds.map((id) => ({ id })),
              },
            }
          : {}),
      },
      include: { services: { select: { id: true, name: true } } },
    });

    return { ...provider, deskToken };
  }

  async findAll(
    tenantId: string,
    locationId: string | undefined,
    viewer: Viewer,
  ) {
    const { locationId: here } = scopeWhere(
      viewer,
      locationId ? { locationId } : {},
    );
    const staffMembers = await this.prisma.staff.findMany({
      where: {
        tenantId,
        // Someone without a branch works at all of them.
        ...(here && { OR: [{ locationId: here }, { locationId: null }] }),
      },
      omit: { deskToken: false },
      include: {
        services: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
    });

    // Give every STAFF user a staff record, unless they have one at any branch.
    const linked = here
      ? await this.prisma.staff.findMany({
          where: { tenantId },
          select: { userId: true, email: true },
        })
      : staffMembers;
    const linkedUserIds = new Set(linked.map((s) => s.userId));
    const linkedEmails = new Set(linked.map((s) => s.email?.toLowerCase()));
    const staffUsers = await this.prisma.user.findMany({
      where: { tenantId, role: 'STAFF' },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        allowedLocationIds: true,
        allowedServiceIds: true,
      },
    });
    const unlinkedUsers = staffUsers.filter(
      (u) =>
        !linkedUserIds.has(u.id) &&
        !linkedEmails.has(u.email?.toLowerCase() || ' '),
    );

    if (unlinkedUsers.length > 0) {
      for (const u of unlinkedUsers) {
        const token = randomBytes(24).toString('hex');
        const createdStaff = await this.prisma.staff.create({
          data: {
            tenantId,
            userId: u.id,
            email: u.email,
            name: u.name || u.email.split('@')[0],
            phone: u.phone,
            title: DEFAULT_JOB_TITLE,
            status: 'ACTIVE',
            deskToken: token,
            locationId: u.allowedLocationIds?.[0] || undefined,
            ...(u.allowedServiceIds && u.allowedServiceIds.length > 0
              ? {
                  services: {
                    connect: u.allowedServiceIds.map((id) => ({ id })),
                  },
                }
              : {}),
          },
          include: {
            services: { select: { id: true, name: true } },
            location: { select: { id: true, name: true } },
          },
        });
        if (
          !here ||
          !createdStaff.locationId ||
          mayOpenDesk(viewer, createdStaff)
        )
          staffMembers.push({ ...createdStaff, deskToken: token });
      }
    }

    // Ensure all staff have a deskToken
    for (const s of staffMembers) {
      if (!s.deskToken) {
        const token = randomBytes(24).toString('hex');
        await this.prisma.staff.update({
          where: { id: s.id },
          data: { deskToken: token },
        });
        s.deskToken = token;
      }
    }

    const clinical = hasClinicalAccess(viewer)
      ? new Set<string>()
      : await this.clinicalUserIds(
          tenantId,
          staffMembers.map((s) => s.userId),
        );
    return staffMembers.map((s) =>
      (s.userId && clinical.has(s.userId)) || !mayOpenDesk(viewer, s)
        ? { ...s, deskToken: null }
        : s,
    );
  }

  async findOne(id: string, tenantId: string) {
    const provider = await this.prisma.staff.findFirst({
      where: { id, tenantId },
      include: {
        services: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
      },
    });
    if (!provider) {
      throw new NotFoundException(`Provider with ID ${id} not found`);
    }
    return provider;
  }

  async update(
    id: string,
    tenantId: string,
    dto: Partial<CreateProviderDto>,
    viewer: Viewer,
  ) {
    const current = await this.findOne(id, tenantId); // verify exists
    // A profile is matched to an account by email as well.
    this.assertMayGiveJob(
      viewer,
      dto,
      ...(dto.email !== undefined && dto.email !== current.email
        ? [current]
        : []),
    );

    const { serviceIds, weeklySchedule, exceptionDates, ...rawRest } = dto;
    // Strip protected fields to prevent cross-tenant reassignment or token overwrite
    const {
      tenantId: _t,
      id: _id,
      userId: _u,
      deskToken: _d,
      user: _user,
      tenant: _tenant,
      ...rest
    } = rawRest as Record<string, any>;
    void _t;
    void _id;
    void _u;
    void _d;
    void _user;
    void _tenant;

    if (rest.locationId !== undefined && rest.locationId !== current.locationId)
      rest.locationId = branchToSave(viewer, rest.locationId);
    checkHours(weeklySchedule);
    await assertTenantOwns(this.prisma, tenantId, {
      locationId: rest.locationId,
    });
    await this.assertServiceIdsOwned(tenantId, serviceIds);
    const saved = await this.prisma.staff.update({
      where: { id },
      data: {
        ...rest,
        ...(weeklySchedule !== undefined
          ? { weeklySchedule: weeklySchedule ?? Prisma.DbNull }
          : {}),
        ...(exceptionDates !== undefined
          ? { exceptionDates: exceptionDates as any }
          : {}),
        ...(serviceIds !== undefined
          ? {
              services: {
                set: serviceIds.map((sid) => ({ id: sid })),
              },
            }
          : {}),
      },
      include: { services: { select: { id: true, name: true } } },
    });
    if (saved.locationId !== current.locationId)
      this.realtime?.accessChanged(id, saved.userId);
    return saved;
  }

  async updateOwnStatus(
    tenantId: string,
    actor: { staffId?: string; userId?: string },
    body: { availabilityStatus: string; stationLabel?: string | null },
  ) {
    const allowed = ['AVAILABLE', 'BUSY', 'ON_BREAK', 'OFFLINE'];
    const nextStatus = String(body?.availabilityStatus || '').toUpperCase();
    if (!allowed.includes(nextStatus)) {
      throw new NotFoundException('Invalid availability status');
    }
    const staff = actor.staffId
      ? await this.prisma.staff.findFirst({
          where: { id: actor.staffId, tenantId },
        })
      : actor.userId
        ? await this.prisma.staff.findFirst({
            where: { userId: actor.userId, tenantId },
          })
        : null;
    if (!staff) {
      return {
        availabilityStatus: nextStatus,
        stationLabel: body.stationLabel ?? null,
        persisted: false,
      };
    }
    const updated = await this.prisma.staff.update({
      where: { id: staff.id },
      data: {
        availabilityStatus: nextStatus,
        ...(body.stationLabel !== undefined
          ? {
              stationLabel: body.stationLabel
                ? String(body.stationLabel).slice(0, 80)
                : null,
            }
          : {}),
      },
      select: { id: true, availabilityStatus: true, stationLabel: true },
    });
    return { ...updated, persisted: true };
  }

  async updateSchedule(
    id: string,
    tenantId: string,
    weeklySchedule: Partial<Week> | null,
    exceptionDates?: ExceptionDate[],
  ) {
    checkHours(weeklySchedule);
    await this.findOne(id, tenantId);
    return this.prisma.staff.update({
      where: { id },
      data: {
        weeklySchedule: weeklySchedule ?? Prisma.DbNull,
        ...(exceptionDates !== undefined
          ? { exceptionDates: exceptionDates as any }
          : {}),
      },
    });
  }

  async updateServices(id: string, tenantId: string, serviceIds: string[]) {
    await this.findOne(id, tenantId);
    await this.assertServiceIdsOwned(tenantId, serviceIds);
    return this.prisma.staff.update({
      where: { id },
      data: {
        services: {
          set: serviceIds.map((sid) => ({ id: sid })),
        },
      },
      include: { services: { select: { id: true, name: true } } },
    });
  }

  async remove(id: string, tenantId: string, viewer: Viewer) {
    const current = await this.findOne(id, tenantId);
    assertMayChange(viewer, current);
    const { userId } = current;
    const removed = await this.prisma.staff.delete({ where: { id } });
    this.realtime?.accessChanged(id, userId);
    return removed;
  }

  /**
   * Generate (or return existing) a unique desk token for a staff member.
   * The token is used to open the staff kiosk desk without a Qmova login.
   */
  async generateDeskToken(id: string, tenantId: string, viewer: Viewer) {
    const staff = await this.prisma.staff.findFirst({
      where: { id, tenantId },
      select: { deskToken: true, userId: true, locationId: true },
    });
    if (!staff) throw new NotFoundException(`Provider with ID ${id} not found`);
    if (!mayOpenDesk(viewer, staff)) {
      throw new ForbiddenException(
        'This desk opens other locations too. Ask an owner or admin for the link.',
      );
    }
    if (
      !hasClinicalAccess(viewer) &&
      (await this.clinicalUserIds(tenantId, [staff.userId])).size
    ) {
      throw new ForbiddenException(
        'This desk opens patient records. Ask an owner or admin for the link.',
      );
    }
    if (staff.deskToken) return { deskToken: staff.deskToken };

    const token = randomBytes(24).toString('hex');
    await this.prisma.staff.update({
      where: { id },
      data: { deskToken: token },
    });
    return { deskToken: token };
  }

  /**
   * Revoke (clear) a staff member's desk token.
   */
  async revokeDeskToken(id: string, tenantId: string) {
    await this.findOne(id, tenantId);
    await this.prisma.staff.update({
      where: { id },
      data: { deskToken: null },
    });
    return { success: true };
  }

  /**
   * Public (no auth): resolve a desk token to the staff + tenant context.
   * Used by the staff kiosk page to load the correct desk layout.
   */
  async findByDeskToken(token: string) {
    const staff = await this.prisma.staff.findUnique({
      where: { deskToken: token },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            subdomain: true,
            staffViewLayout: true,
          },
        },
        services: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
      },
    });
    if (!staff) throw new NotFoundException('Invalid desk token');

    const sessionToken = this.jwtService.sign(
      {
        sub: staff.id,
        isDeskToken: true,
        staffId: staff.id,
        deskToken: token,
        tenantId: staff.tenantId,
        role: 'STAFF',
        email: staff.email || `${staff.id}@desk.qmova.local`,
      },
      { expiresIn: '24h' },
    );

    return {
      ...staff,
      deskToken: token,
      sessionToken,
    };
  }

  /**
   * Find providers available for a given service. If date is provided, filters by weeklySchedule.
   */
  async findAvailableForService(
    tenantId: string,
    serviceId: string,
    date?: string,
  ) {
    if (!serviceId) throw new BadRequestException('serviceId is required');

    const providers = await this.prisma.staff.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        services: {
          some: { id: serviceId },
        },
      },
      // Anyone can call this: only what a booking page shows.
      select: {
        id: true,
        name: true,
        title: true,
        avatarUrl: true,
        bio: true,
        color: true,
        services: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
        weeklySchedule: true,
        exceptionDates: true,
      },
    });
    const shown = ({
      weeklySchedule: _w,
      exceptionDates: _e,
      ...p
    }: (typeof providers)[number]) => p;

    if (!date) return providers.map(shown);

    const day = new Date(`${date}T12:00:00`);
    const available = providers.filter((p) => worksOn(p, date, day).length > 0);
    return available.map(shown);
  }
}

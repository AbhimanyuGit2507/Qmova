import { DEFAULT_JOB_TITLE } from '@yq/shared';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { randomBytes } from 'crypto';

import { JwtService } from '@nestjs/jwt';
import {
  hasClinicalAccess,
  holdsClinicalGrant,
  isClinicalJob,
  type ClinicalCaller,
} from '../auth/clinical-access.util';
import { SubscriptionService } from '../subscription/subscription.service';

interface WeeklyScheduleSlot {
  day:
    | 'MONDAY'
    | 'TUESDAY'
    | 'WEDNESDAY'
    | 'THURSDAY'
    | 'FRIDAY'
    | 'SATURDAY'
    | 'SUNDAY';
  startTime: string; // "09:00"
  endTime: string; // "17:00"
  enabled: boolean;
}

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
  weeklySchedule?: WeeklyScheduleSlot[];
  exceptionDates?: ExceptionDate[];
  serviceIds?: string[];
}

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly subscriptionService: SubscriptionService,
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
    viewer: ClinicalCaller,
    ...jobs: Array<{ title?: string | null; skills?: string[] | null }>
  ) {
    if (jobs.some(isClinicalJob) && !hasClinicalAccess(viewer, 'write')) {
      throw new ForbiddenException(
        'This job title gives access to patient records. Ask an owner or admin.',
      );
    }
  }

  async create(
    tenantId: string,
    dto: CreateProviderDto,
    viewer: ClinicalCaller,
  ) {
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
    await this.assertServiceIdsOwned(tenantId, serviceIds);
    const { deskToken: _ignored, ...rest } = given;
    void _ignored;
    const deskToken = randomBytes(24).toString('hex');

    const provider = await this.prisma.staff.create({
      data: {
        ...rest,
        tenantId,
        deskToken,
        weeklySchedule: weeklySchedule ? (weeklySchedule as any) : undefined,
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
    viewer: ClinicalCaller,
  ) {
    const staffMembers = await this.prisma.staff.findMany({
      where: {
        tenantId,
        // Someone without a branch works at all of them.
        ...(locationId && { OR: [{ locationId }, { locationId: null }] }),
      },
      omit: { deskToken: false },
      include: {
        services: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
    });

    // Give every STAFF user a staff record, unless they have one at any branch.
    const linked = locationId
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

    if (hasClinicalAccess(viewer)) return staffMembers;
    const clinical = await this.clinicalUserIds(
      tenantId,
      staffMembers.map((s) => s.userId),
    );
    return staffMembers.map((s) =>
      s.userId && clinical.has(s.userId) ? { ...s, deskToken: null } : s,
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
    viewer: ClinicalCaller,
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

    await this.assertServiceIdsOwned(tenantId, serviceIds);
    return this.prisma.staff.update({
      where: { id },
      data: {
        ...rest,
        ...(weeklySchedule !== undefined
          ? { weeklySchedule: weeklySchedule as any }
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
    weeklySchedule: WeeklyScheduleSlot[],
    exceptionDates?: ExceptionDate[],
  ) {
    await this.findOne(id, tenantId);
    return this.prisma.staff.update({
      where: { id },
      data: {
        weeklySchedule: weeklySchedule as any,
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

  async remove(id: string, tenantId: string) {
    await this.findOne(id, tenantId);
    return this.prisma.staff.delete({ where: { id } });
  }

  /**
   * Generate (or return existing) a unique desk token for a staff member.
   * The token is used to open the staff kiosk desk without a Qmova login.
   */
  async generateDeskToken(
    id: string,
    tenantId: string,
    viewer: ClinicalCaller,
  ) {
    const staff = await this.prisma.staff.findFirst({
      where: { id, tenantId },
      select: { deskToken: true, userId: true },
    });
    if (!staff) throw new NotFoundException(`Provider with ID ${id} not found`);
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

    const targetDate = new Date(date);
    const dayOfWeek = targetDate
      .toLocaleDateString('en-US', { weekday: 'long' })
      .toUpperCase();

    // Filter by availability on that day
    const available = providers.filter((p) => {
      const schedule = (p.weeklySchedule as any[]) || [];
      // If no schedule defined, provider is available all days (open availability)
      if (schedule.length === 0) return true;

      const daySlot = schedule.find(
        (s) => s.day === dayOfWeek && s.enabled !== false,
      );
      if (!daySlot) return false;

      // Check exception dates
      const exceptions = (p.exceptionDates as any[]) || [];
      const hasException = exceptions.some((e) => e.date === date);
      return !hasException;
    });
    return available.map(shown);
  }
}

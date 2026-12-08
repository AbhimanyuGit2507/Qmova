import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { randomBytes } from 'crypto';

import { JwtService } from '@nestjs/jwt';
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

  async create(tenantId: string, dto: CreateProviderDto) {
    const currentStaffCount = await this.prisma.staff.count({
      where: { tenantId },
    });
    await this.subscriptionService.checkLimit(
      tenantId,
      'staff',
      currentStaffCount,
    );

    const { serviceIds, weeklySchedule, exceptionDates, ...rest } = dto;
    const deskToken = rest.deskToken || randomBytes(24).toString('hex');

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

    return provider;
  }

  async findAll(tenantId: string, locationId?: string) {
    const staffMembers = await this.prisma.staff.findMany({
      where: {
        tenantId,
        ...(locationId && { locationId }),
      },
      include: {
        services: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
    });

    // Auto-heal any User with role STAFF who doesn't have a staff record yet
    const staffUsers = await this.prisma.user.findMany({
      where: {
        tenantId,
        role: 'STAFF',
      },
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
        !staffMembers.some(
          (s) =>
            s.userId === u.id ||
            (s.email &&
              u.email &&
              s.email.toLowerCase() === u.email.toLowerCase()),
        ),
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
            title: 'Staff Specialist',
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
        staffMembers.push(createdStaff);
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

    return staffMembers;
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

  async update(id: string, tenantId: string, dto: Partial<CreateProviderDto>) {
    await this.findOne(id, tenantId); // verify exists

    const { serviceIds, weeklySchedule, exceptionDates, ...rest } = dto;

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
  async generateDeskToken(id: string, tenantId: string) {
    const staff = await this.findOne(id, tenantId);
    if (staff.deskToken) return { deskToken: staff.deskToken };

    const token = randomBytes(24).toString('hex');
    const updated = await this.prisma.staff.update({
      where: { id },
      data: { deskToken: token },
    });
    return { deskToken: updated.deskToken };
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
        deskToken: staff.deskToken,
        tenantId: staff.tenantId,
        role: 'STAFF',
        email: staff.email || `${staff.id}@desk.qmova.local`,
      },
      { expiresIn: '24h' },
    );

    return {
      ...staff,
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
      include: {
        services: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
      },
    });

    if (!date) return providers;

    const targetDate = new Date(date);
    const dayOfWeek = targetDate
      .toLocaleDateString('en-US', { weekday: 'long' })
      .toUpperCase();

    // Filter by availability on that day
    return providers.filter((p) => {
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
  }
}

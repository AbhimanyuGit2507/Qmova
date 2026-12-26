import { randomUUID } from 'crypto';
import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { addDays, differenceInCalendarDays, isValid, parseISO } from 'date-fns';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeBus } from '../events/realtime.bus';
import { assertTenantOwns } from '../common/tenant-ownership';
import {
  scopeWhere,
  type BranchScopedUser,
} from '../membership/branch-scope.util';
import { APPOINTMENT_STATUSES_FREEING_SLOT } from '../booking/slot-capacity';
import { CreateBlockOffDto, RepeatBlockOffDto } from './dto/block-off.dto';

const DAY_MS = 86_400_000;
const LONGEST_REPEAT_DAYS = 366;
const WALL = "yyyy-MM-dd'T'HH:mm:ss.SSS";

/**
 * Every date of a repeating block. The clock at the branch stays the same
 * when daylight saving starts or ends.
 */
function repeatedTimes(
  start: Date,
  end: Date,
  repeat: RepeatBlockOffDto,
  zone: string,
): { startTime: Date; endTime: Date }[] {
  const from = formatInTimeZone(start, zone, WALL);
  const to = formatInTimeZone(end, zone, WALL);
  const first = parseISO(from.slice(0, 10));
  const last = parseISO(repeat.until);
  const days = differenceInCalendarDays(last, first);
  if (!isValid(last) || days < 0)
    throw new BadRequestException(
      'The last day has to be on or after the first.',
    );
  if (days > LONGEST_REPEAT_DAYS)
    throw new BadRequestException('Choose a last day within one year.');

  const step = repeat.every === 'WEEK' ? 7 : 1;
  if (end.getTime() - start.getTime() > step * DAY_MS)
    throw new BadRequestException(
      `A block that is longer than ${step === 7 ? 'a week' : 'a day'} cannot repeat this often.`,
    );

  const on = (wall: string, plus: number) =>
    fromZonedTime(
      formatWall(addDays(parseISO(wall.slice(0, 10)), plus)) + wall.slice(10),
      zone,
    );
  const out: { startTime: Date; endTime: Date }[] = [];
  for (let d = 0; d <= days; d += step) {
    const weekday = addDays(first, d).getDay();
    if (repeat.every === 'WEEKDAY' && (weekday === 0 || weekday === 6))
      continue;
    out.push({ startTime: on(from, d), endTime: on(to, d) });
  }
  if (!out.length)
    throw new BadRequestException('There is no weekday before the last day.');
  return out;
}

const formatWall = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

@Injectable()
export class BlockOffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeBus,
  ) {}

  async createBlockOff(tenantId: string, data: CreateBlockOffDto) {
    if (new Date(data.startTime) >= new Date(data.endTime)) {
      throw new BadRequestException('The end has to be later than the start.');
    }
    if (!data.locationId && !data.queueId) {
      throw new BadRequestException('Choose a branch or a line.');
    }
    await assertTenantOwns(this.prisma, tenantId, {
      locationId: data.locationId,
      queueId: data.queueId,
    });

    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);
    const times = data.repeat
      ? repeatedTimes(
          startTime,
          endTime,
          data.repeat,
          await this.zoneOf(tenantId, data),
        )
      : [{ startTime, endTime }];
    const repeatId = times.length > 1 ? randomUUID() : null;

    const [first] = await this.prisma.blockOff.createManyAndReturn({
      data: times.map((t) => ({
        ...t,
        tenantId,
        locationId: data.locationId,
        queueId: data.queueId,
        reason: data.reason,
        repeatId,
      })),
    });

    this.realtime.broadcastTenantUpdate(tenantId, 'blockoff_created', {
      id: first.id,
      locationId: first.locationId,
    });

    return {
      ...first,
      count: times.length,
      booked: await this.bookedIn(tenantId, data, times),
    };
  }

  private async zoneOf(
    tenantId: string,
    where: { locationId?: string; queueId?: string },
  ): Promise<string> {
    const locationId =
      where.locationId ??
      (
        await this.prisma.queue.findFirst({
          where: { id: where.queueId, tenantId },
          select: { locationId: true },
        })
      )?.locationId;
    const branch = locationId
      ? await this.prisma.location.findFirst({
          where: { id: locationId, tenantId },
          select: { timezone: true },
        })
      : null;
    return branch?.timezone || 'UTC';
  }

  /** Bookings that were already there. They stay; someone has to move them. */
  private async bookedIn(
    tenantId: string,
    where: { locationId?: string; queueId?: string },
    times: { startTime: Date; endTime: Date }[],
  ): Promise<number> {
    if (!where.locationId || where.queueId) return 0;
    const booked = await this.prisma.appointment.findMany({
      where: {
        tenantId,
        locationId: where.locationId,
        status: {
          notIn: [...APPOINTMENT_STATUSES_FREEING_SLOT, 'BLOCKED', 'COMPLETED'],
        },
        scheduledStart: { lt: times[times.length - 1].endTime },
        scheduledEnd: { gt: times[0].startTime },
      },
      select: { scheduledStart: true, scheduledEnd: true },
    });
    return booked.filter((b) =>
      times.some(
        (t) => b.scheduledStart < t.endTime && b.scheduledEnd > t.startTime,
      ),
    ).length;
  }

  async getBlockOffs(
    user: BranchScopedUser & { tenantId: string },
    locationId?: string,
    queueId?: string,
  ) {
    return this.prisma.blockOff.findMany({
      where: scopeWhere(user, {
        tenantId: user.tenantId,
        ...(locationId ? { locationId } : {}),
        ...(queueId ? { queueId } : {}),
      }),
      orderBy: { startTime: 'asc' },
    });
  }

  async deleteBlockOff(tenantId: string, id: string, andLater = false) {
    const blockOff = await this.prisma.blockOff.findUnique({
      where: { id },
    });

    if (!blockOff || blockOff.tenantId !== tenantId) {
      throw new NotFoundException('Block-off not found');
    }

    if (blockOff.source === 'GOOGLE') {
      throw new BadRequestException(
        'This busy time comes from Google Calendar. Change it there.',
      );
    }

    const { repeatId, startTime } = blockOff;
    const { count } = await this.prisma.blockOff.deleteMany({
      where:
        andLater && repeatId
          ? { tenantId, repeatId, startTime: { gte: startTime } }
          : { id, tenantId },
    });

    this.realtime.broadcastTenantUpdate(tenantId, 'blockoff_deleted', {
      id,
      locationId: blockOff.locationId,
    });

    return { success: true, count };
  }
}

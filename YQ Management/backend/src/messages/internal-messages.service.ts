import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import {
  DomainEvents,
  RealtimePeopleEvent,
  type Audience,
} from '../events/domain-events';
import type {
  CreateInternalMessageDto,
  InternalChannel,
  MarkInternalReadDto,
} from './dto/internal-message.dto';

export interface InternalMessageUser {
  userId?: string;
  sub?: string;
  name?: string;
  email?: string;
  role: string;
  tenantId: string;
}

const MANAGERIAL_ROLES = new Set(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']);

@Injectable()
export class InternalMessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
  ) {}

  private callerId(user: InternalMessageUser): string {
    return user.userId || user.sub || '';
  }

  private buildVisibilityWhere(
    user: InternalMessageUser,
    channel?: InternalChannel,
    peerId?: string,
  ) {
    const uid = this.callerId(user);
    const isManagerial = MANAGERIAL_ROLES.has(String(user.role));

    const managersScope = isManagerial
      ? { channel: 'MANAGERS' }
      : {
          channel: 'MANAGERS',
          OR: [
            { senderId: uid },
            { recipientId: uid },
            {
              AND: [
                { recipientId: null },
                {
                  senderRole: {
                    in: ['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER'],
                  },
                },
              ],
            },
          ],
        };

    const directScope = peerId
      ? {
          channel: 'DIRECT',
          OR: [
            { senderId: uid, recipientId: peerId },
            { senderId: peerId, recipientId: uid },
          ],
        }
      : {
          channel: 'DIRECT',
          OR: [{ senderId: uid }, { recipientId: uid }],
        };

    if (channel === 'TEAM') {
      return { tenantId: user.tenantId, channel: 'TEAM' };
    }
    if (channel === 'MANAGERS') {
      return { tenantId: user.tenantId, ...managersScope };
    }
    if (channel === 'DIRECT') {
      return { tenantId: user.tenantId, ...directScope };
    }

    return {
      tenantId: user.tenantId,
      OR: [{ channel: 'TEAM' }, managersScope, directScope],
    };
  }

  private formatMessage(m: any) {
    return {
      id: m.id,
      tenantId: m.tenantId,
      senderId: m.senderId,
      senderName: m.sender?.name || m.senderName || 'Team Member',
      senderRole: m.sender?.role || m.senderRole || 'STAFF',
      recipientId: m.recipientId,
      recipientName: m.recipient?.name || null,
      recipientRole: m.recipient?.role || null,
      channel: m.channel,
      visitId: m.visitId,
      visit: m.visit
        ? {
            id: m.visit.id,
            displayId: m.visit.displayId,
            customerName: m.visit.customer?.name || null,
            serviceName: m.visit.service?.name || null,
          }
        : null,
      body: m.body,
      readByIds: m.readByIds || [],
      createdAt: m.createdAt,
    };
  }

  async list(
    user: InternalMessageUser,
    channel?: InternalChannel,
    peerId?: string,
    limit = 60,
  ) {
    const safeLimit = Math.min(Math.max(Number(limit) || 60, 1), 150);
    const where = this.buildVisibilityWhere(user, channel, peerId);
    const rows = await this.prisma.internalMessage.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
      include: {
        sender: { select: { id: true, name: true, role: true } },
        recipient: { select: { id: true, name: true, role: true } },
        visit: {
          select: {
            id: true,
            displayId: true,
            customer: { select: { name: true } },
            service: { select: { name: true } },
          },
        },
      },
    });
    return rows.reverse().map((r) => this.formatMessage(r));
  }

  async send(user: InternalMessageUser, dto: CreateInternalMessageDto) {
    const text = (dto.body || '').trim();
    if (!text) {
      throw new BadRequestException('Message text cannot be empty');
    }

    const channel: InternalChannel = dto.channel || 'MANAGERS';
    if (channel === 'DIRECT' && !dto.recipientId) {
      throw new BadRequestException(
        'A recipient is required for direct staff messages',
      );
    }

    const uid = this.callerId(user);
    const senderRecord = uid
      ? await this.prisma.user.findFirst({
          where: { id: uid, tenantId: user.tenantId },
          select: { id: true, name: true, role: true },
        })
      : null;

    if (dto.recipientId) {
      const recipient = await this.prisma.user.findFirst({
        where: { id: dto.recipientId, tenantId: user.tenantId },
        select: { id: true },
      });
      if (!recipient) {
        throw new NotFoundException('Recipient not found in this workspace');
      }
    }

    if (dto.visitId) {
      const visit = await this.prisma.visit.findFirst({
        where: { id: dto.visitId, tenantId: user.tenantId },
        select: { id: true },
      });
      if (!visit) {
        throw new NotFoundException('Referenced visit not found');
      }
    }

    const created = await this.prisma.internalMessage.create({
      data: {
        tenantId: user.tenantId,
        senderId: senderRecord?.id ?? null,
        senderName:
          senderRecord?.name ||
          user.name ||
          user.email?.split('@')[0] ||
          'Staff',
        senderRole: senderRecord?.role || user.role,
        recipientId: dto.recipientId || null,
        channel,
        visitId: dto.visitId || null,
        body: text,
        readByIds: senderRecord?.id ? [senderRecord.id] : [],
      },
      include: {
        sender: { select: { id: true, name: true, role: true } },
        recipient: { select: { id: true, name: true, role: true } },
        visit: {
          select: {
            id: true,
            displayId: true,
            customer: { select: { name: true } },
            service: { select: { name: true } },
          },
        },
      },
    });

    const formatted = this.formatMessage(created);
    this.events.emit(
      DomainEvents.RealtimePeople,
      new RealtimePeopleEvent(
        user.tenantId,
        this.audienceOf(created),
        'INTERNAL_MESSAGE',
        formatted,
      ),
    );
    return formatted;
  }

  /** The people buildVisibilityWhere lets read this message. */
  private audienceOf(m: {
    channel: string;
    senderId: string | null;
    senderRole: string | null;
    recipientId: string | null;
  }): Audience {
    const userIds = [m.senderId, m.recipientId];
    if (m.channel === 'DIRECT') return { userIds };
    const toStaff =
      !m.recipientId && MANAGERIAL_ROLES.has(String(m.senderRole));
    return {
      everyone: m.channel === 'TEAM' || toStaff,
      managers: true,
      userIds,
    };
  }

  async unreadCount(user: InternalMessageUser): Promise<{ count: number }> {
    const uid = this.callerId(user);
    if (!uid) return { count: 0 };
    const where = this.buildVisibilityWhere(user);
    const count = await this.prisma.internalMessage.count({
      where: {
        ...where,
        senderId: { not: uid },
        NOT: { readByIds: { has: uid } },
      },
    });
    return { count };
  }

  async markRead(user: InternalMessageUser, dto: MarkInternalReadDto) {
    const uid = this.callerId(user);
    if (!uid) return { updated: 0 };
    const where = this.buildVisibilityWhere(user, dto.channel, dto.peerId);
    const unread = await this.prisma.internalMessage.findMany({
      where: {
        ...where,
        senderId: { not: uid },
        NOT: { readByIds: { has: uid } },
      },
      select: { id: true },
      take: 150,
    });
    if (unread.length === 0) return { updated: 0 };

    await this.prisma.$transaction(
      unread.map((row) =>
        this.prisma.internalMessage.update({
          where: { id: row.id },
          data: { readByIds: { push: uid } },
        }),
      ),
    );
    return { updated: unread.length };
  }
}

import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomBytes } from 'crypto';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionService } from '../subscription/subscription.service';

const DAY = 24 * 60 * 60 * 1000;
const newCode = () => randomBytes(4).toString('hex').toUpperCase();

@Injectable()
export class InvitationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    @Inject(forwardRef(() => SubscriptionService))
    private readonly subscriptionService: SubscriptionService,
  ) {}

  /** Inviting the same person again renews their invite instead of adding one. */
  async inviteByEmail(
    tenantId: string,
    invite: {
      email: string;
      role: Role;
      allowedLocationIds: string[];
      allowedPages: string[];
    },
    inviterName: string,
  ) {
    const [tenant, member, pending] = await Promise.all([
      this.prisma.tenant.findUniqueOrThrow({
        where: { id: tenantId },
        select: { name: true },
      }),
      this.prisma.user.findFirst({
        where: { tenantId, email: invite.email },
        select: { id: true },
      }),
      this.prisma.invitation.findFirst({
        where: { tenantId, email: invite.email, used: false },
        select: { id: true },
      }),
    ]);
    if (member) {
      throw new BadRequestException('This person is already on your team.');
    }
    if (!pending) await this.assertRoomForOneMore(tenantId);

    const data = {
      ...invite,
      code: newCode(),
      expiresAt: new Date(Date.now() + 7 * DAY),
      usedCount: 0,
    };
    const { code } = pending
      ? await this.prisma.invitation.update({ where: { id: pending.id }, data })
      : await this.prisma.invitation.create({
          data: { ...data, tenantId, maxUses: 1 },
        });

    await this.emailService.sendTeamInviteEmail(
      invite.email,
      code,
      inviterName,
      tenant.name,
      invite.role,
    );
  }

  async createJoinCode(tenantId: string, role: Role, allowedPages: string[]) {
    await this.assertRoomForOneMore(tenantId);
    return this.prisma.invitation.create({
      data: {
        tenantId,
        code: newCode(),
        role,
        maxUses: 100,
        expiresAt: new Date(Date.now() + 30 * DAY),
        allowedPages,
      },
    });
  }

  private async assertRoomForOneMore(tenantId: string) {
    const [users, invites] = await Promise.all([
      this.prisma.user.count({ where: { tenantId } }),
      this.prisma.invitation.count({ where: { tenantId, used: false } }),
    ]);
    await this.subscriptionService.checkLimit(
      tenantId,
      'staff',
      users + invites,
    );
  }
}

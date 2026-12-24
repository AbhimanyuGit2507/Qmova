import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeBus } from '../events/realtime.bus';
import { assertTenantOwns } from '../common/tenant-ownership';
import {
  scopeWhere,
  type BranchScopedUser,
} from '../membership/branch-scope.util';
import { CreateBlockOffDto } from './dto/block-off.dto';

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

    const blockOff = await this.prisma.blockOff.create({
      data: {
        tenantId,
        locationId: data.locationId,
        queueId: data.queueId,
        startTime: new Date(data.startTime),
        endTime: new Date(data.endTime),
        reason: data.reason,
      },
    });

    this.realtime.broadcastTenantUpdate(tenantId, 'blockoff_created', {
      id: blockOff.id,
    });

    return blockOff;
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

  async deleteBlockOff(tenantId: string, id: string) {
    const blockOff = await this.prisma.blockOff.findUnique({
      where: { id },
    });

    if (!blockOff || blockOff.tenantId !== tenantId) {
      throw new NotFoundException('Block-off not found');
    }

    await this.prisma.blockOff.delete({ where: { id } });

    this.realtime.broadcastTenantUpdate(tenantId, 'blockoff_deleted', { id });

    return { success: true };
  }
}

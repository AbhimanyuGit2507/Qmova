import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { assertTenantOwnsAll } from '../common/tenant-ownership';
import { CreateSlaPolicyDto, UpdateSlaPolicyDto } from './dto/sla-policy.dto';

/** The warning has to come before the alert, or it is never seen. */
export function assertWaitLimits(warning: number, alert: number) {
  if (warning >= alert) {
    throw new BadRequestException(
      'The alert has to come later than the warning.',
    );
  }
}

@Injectable()
export class SlaPolicyService {
  constructor(private prisma: PrismaService) {}

  async findAll(tenantId: string) {
    return this.prisma.slaPolicy.findMany({
      where: { tenantId },
      include: { services: { select: { id: true, name: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async create(tenantId: string, data: CreateSlaPolicyDto) {
    await assertTenantOwnsAll(this.prisma, tenantId, {
      serviceIds: data.serviceIds,
    });
    assertWaitLimits(data.warningThresholdMins, data.breachThresholdMins);
    return this.prisma.slaPolicy.create({
      data: {
        name: data.name,
        warningThresholdMins: data.warningThresholdMins,
        breachThresholdMins: data.breachThresholdMins,
        escalationPhones: data.escalationPhones || [],
        tenantId,
        services: data.serviceIds
          ? {
              connect: data.serviceIds.map((id: string) => ({ id })),
            }
          : undefined,
      },
    });
  }

  async update(id: string, tenantId: string, data: UpdateSlaPolicyDto) {
    const policy = await this.prisma.slaPolicy.findFirst({
      where: { id, tenantId },
    });
    if (!policy) throw new NotFoundException('Waiting time alert not found');
    await assertTenantOwnsAll(this.prisma, tenantId, {
      serviceIds: data.serviceIds,
    });
    assertWaitLimits(
      data.warningThresholdMins ?? policy.warningThresholdMins,
      data.breachThresholdMins ?? policy.breachThresholdMins,
    );

    return this.prisma.slaPolicy.update({
      where: { id },
      data: {
        name: data.name,
        warningThresholdMins: data.warningThresholdMins,
        breachThresholdMins: data.breachThresholdMins,
        escalationPhones: data.escalationPhones,
        services: data.serviceIds
          ? {
              set: data.serviceIds.map((id: string) => ({ id })),
            }
          : undefined,
      },
    });
  }

  async remove(id: string, tenantId: string) {
    const policy = await this.prisma.slaPolicy.findFirst({
      where: { id, tenantId },
    });
    if (!policy) throw new NotFoundException('Waiting time alert not found');

    // Remove relations first
    await this.prisma.service.updateMany({
      where: { slaPolicyId: id, tenantId },
      data: { slaPolicyId: null },
    });

    return this.prisma.slaPolicy.delete({
      where: { id },
    });
  }
}

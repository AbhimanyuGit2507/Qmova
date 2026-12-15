import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { assertTenantOwnsAll } from '../common/tenant-ownership';
import { CreateSlaPolicyDto, UpdateSlaPolicyDto } from './dto/sla-policy.dto';

@Injectable()
export class SlaPolicyService {
  constructor(private prisma: PrismaService) {}

  async findAll(tenantId: string) {
    return this.prisma.slaPolicy.findMany({
      where: { tenantId },
      include: {
        services: { select: { id: true, name: true } },
        _count: {
          select: { services: true },
        },
      },
    });
  }

  async create(tenantId: string, data: CreateSlaPolicyDto) {
    await assertTenantOwnsAll(this.prisma, tenantId, {
      serviceIds: data.serviceIds,
    });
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
    if (!policy) throw new NotFoundException('SLA Policy not found');
    await assertTenantOwnsAll(this.prisma, tenantId, {
      serviceIds: data.serviceIds,
    });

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
    if (!policy) throw new NotFoundException('SLA Policy not found');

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

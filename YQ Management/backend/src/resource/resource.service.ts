import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  assertMayChange,
  branchToSave,
  scopeWhere,
  type BranchScopedUser,
} from '../membership/branch-scope.util';
import {
  assertTenantOwns,
  assertTenantOwnsAll,
} from '../common/tenant-ownership';
import { CreateResourceDto } from './dto/create-resource.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';

@Injectable()
export class ResourceService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    user: BranchScopedUser & { tenantId: string },
    createResourceDto: CreateResourceDto,
  ) {
    const { tenantId } = user;
    const { serviceIds, ...rest } = createResourceDto;
    rest.locationId = branchToSave(user, rest.locationId);
    await this.assertOwn(tenantId, rest.locationId, serviceIds);
    return this.prisma.resource.create({
      data: {
        ...rest,
        tenantId,
        services:
          serviceIds && serviceIds.length > 0
            ? { connect: serviceIds.map((id) => ({ id })) }
            : undefined,
      },
      include: { services: true },
    });
  }

  private async assertOwn(
    tenantId: string,
    locationId?: string | null,
    serviceIds?: string[],
  ) {
    await assertTenantOwns(this.prisma, tenantId, { locationId });
    await assertTenantOwnsAll(this.prisma, tenantId, { serviceIds });
  }

  async findAll(
    user: BranchScopedUser & { tenantId: string },
    locationId?: string,
  ) {
    const { locationId: here } = scopeWhere(
      user,
      locationId ? { locationId } : {},
    );
    return this.prisma.resource.findMany({
      where: {
        tenantId: user.tenantId,
        // One without a branch is shared by all of them.
        ...(here && { OR: [{ locationId: here }, { locationId: null }] }),
      },
      include: { services: true },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string, tenantId: string) {
    const resource = await this.prisma.resource.findFirst({
      where: { id, tenantId },
      include: { services: true },
    });
    if (!resource) {
      throw new NotFoundException(`Resource with ID ${id} not found`);
    }
    return resource;
  }

  async update(
    id: string,
    user: BranchScopedUser & { tenantId: string },
    updateResourceDto: UpdateResourceDto,
  ) {
    const { tenantId } = user;
    const current = await this.findOne(id, tenantId);
    assertMayChange(user, current);
    const { serviceIds, ...rest } = updateResourceDto;
    if (rest.locationId !== undefined && rest.locationId !== current.locationId)
      rest.locationId = branchToSave(user, rest.locationId);
    await this.assertOwn(tenantId, rest.locationId, serviceIds);
    return this.prisma.resource.update({
      where: { id },
      data: {
        ...rest,
        services:
          serviceIds !== undefined
            ? { set: serviceIds.map((id) => ({ id })) }
            : undefined,
      },
      include: { services: true },
    });
  }

  async remove(id: string, user: BranchScopedUser & { tenantId: string }) {
    assertMayChange(user, await this.findOne(id, user.tenantId));
    return this.prisma.resource.delete({
      where: { id },
    });
  }
}

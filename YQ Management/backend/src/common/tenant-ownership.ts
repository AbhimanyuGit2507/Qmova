import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';

export interface OwnedRefs {
  customerId?: string | null;
  locationId?: string | null;
  serviceId?: string | null;
  queueId?: string | null;
  staffId?: string | null;
  resourceId?: string | null;
}

/**
 * Checks that every id the client sent belongs to this business, so a
 * record can never be linked to another business's customer, service,
 * queue, staff member or resource.
 */
export async function assertTenantOwns(
  prisma: PrismaService,
  tenantId: string,
  refs: OwnedRefs,
): Promise<void> {
  const checks: [string, string | null | undefined, () => Promise<unknown>][] =
    [
      [
        'Customer',
        refs.customerId,
        () =>
          prisma.customer.findFirst({
            where: { id: refs.customerId!, tenantId },
            select: { id: true },
          }),
      ],
      [
        'Location',
        refs.locationId,
        () =>
          prisma.location.findFirst({
            where: { id: refs.locationId!, tenantId },
            select: { id: true },
          }),
      ],
      [
        'Service',
        refs.serviceId,
        () =>
          prisma.service.findFirst({
            where: { id: refs.serviceId!, tenantId },
            select: { id: true },
          }),
      ],
      [
        'Queue',
        refs.queueId,
        () =>
          prisma.queue.findFirst({
            where: { id: refs.queueId!, tenantId },
            select: { id: true },
          }),
      ],
      [
        'Staff member',
        refs.staffId,
        () =>
          prisma.staff.findFirst({
            where: { id: refs.staffId!, tenantId },
            select: { id: true },
          }),
      ],
      [
        'Resource',
        refs.resourceId,
        () =>
          prisma.resource.findFirst({
            where: { id: refs.resourceId!, tenantId },
            select: { id: true },
          }),
      ],
    ];
  for (const [label, id, find] of checks) {
    if (!id) continue;
    if (!(await find())) throw new BadRequestException(`${label} not found`);
  }
}

export interface OwnedRefLists {
  serviceIds?: string[];
  queueIds?: string[];
  staffIds?: string[];
  resourceIds?: string[];
}

/** List version of {@link assertTenantOwns}, for many-to-many links. */
export async function assertTenantOwnsAll(
  prisma: PrismaService,
  tenantId: string,
  refs: OwnedRefLists,
): Promise<void> {
  const checks: [
    string,
    string[] | undefined,
    (where: { id: { in: string[] }; tenantId: string }) => PromiseLike<number>,
  ][] = [
    ['services', refs.serviceIds, (where) => prisma.service.count({ where })],
    ['queues', refs.queueIds, (where) => prisma.queue.count({ where })],
    ['staff members', refs.staffIds, (where) => prisma.staff.count({ where })],
    [
      'resources',
      refs.resourceIds,
      (where) => prisma.resource.count({ where }),
    ],
  ];
  for (const [label, list, count] of checks) {
    const ids = [...new Set(list ?? [])];
    if (ids.length === 0) continue;
    if ((await count({ id: { in: ids }, tenantId })) !== ids.length) {
      throw new BadRequestException(`Some ${label} were not found`);
    }
  }
}

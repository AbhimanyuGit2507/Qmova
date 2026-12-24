import { ForbiddenException } from '@nestjs/common';
import type { Customer, Prisma, PrismaClient } from '@prisma/client';
import { isRealName, sameName } from '@yq/shared';
import { getPhoneLookupVariants } from '../utils/phone.util';

type Db = Pick<PrismaClient, 'customer'>;

interface Contact {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
}

export const contactWhere = ({
  phone,
  email,
}: Contact): Prisma.CustomerWhereInput[] => [
  ...(phone ? [{ phone: { in: getPhoneLookupVariants(phone) } }] : []),
  ...(email?.trim()
    ? [{ email: { equals: email.trim(), mode: 'insensitive' as const } }]
    : []),
];

/**
 * Staff blocked this person, so they cannot join or book by themselves any
 * more. It goes by the number or address: another name does not get around it.
 */
export async function assertNotBlocked(
  db: Db,
  tenantId: string,
  contact: Contact,
): Promise<void> {
  const where = contactWhere(contact);
  if (where.length === 0) return;
  const blocked = await db.customer.findFirst({
    where: { tenantId, erasedAt: null, isBlocked: true, OR: where },
    select: { id: true },
  });
  if (blocked)
    throw new ForbiddenException(
      'You cannot book or join online here. Please contact the business.',
    );
}

/** Of the people at one number or address, the one this name belongs to. */
export function pickPerson<T extends { name: string }>(
  people: T[],
  name?: string | null,
): T | undefined {
  if (!isRealName(name)) return people[0];
  return (
    people.find((p) => p.name.toLowerCase() === name!.trim().toLowerCase()) ??
    people.find((p) => isRealName(p.name) && sameName(p.name, name!)) ??
    people.find((p) => !isRealName(p.name))
  );
}

/**
 * The customer record for someone who joins or books: theirs when the contact
 * and the name fit, otherwise a new one. Never another person's record just
 * because the phone is shared.
 */
export async function findOrCreatePerson(
  db: Db,
  tenantId: string,
  contact: Contact,
): Promise<Customer> {
  const email = contact.email?.trim().toLowerCase() || null;
  const where = contactWhere(contact);
  const people = where.length
    ? await db.customer.findMany({
        where: { tenantId, erasedAt: null, OR: where },
        orderBy: { updatedAt: 'desc' },
        take: 25,
      })
    : [];
  const person = pickPerson(people, contact.name);
  if (!person) {
    return db.customer.create({
      data: {
        tenantId,
        name: contact.name?.trim() || 'Walk-in',
        phone: contact.phone || null,
        email,
      },
    });
  }
  const learned = {
    ...(email && !person.email ? { email } : {}),
    ...(contact.phone && !person.phone ? { phone: contact.phone } : {}),
    ...(isRealName(contact.name) && !isRealName(person.name)
      ? { name: contact.name!.trim() }
      : {}),
  };
  return Object.keys(learned).length
    ? db.customer.update({ where: { id: person.id }, data: learned })
    : person;
}

import { ForbiddenException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';

/** Someone on the team, as far as "who does this stage" is concerned. */
export interface Doer {
  role?: string | null;
  jobTitle?: string | null;
  skills?: string[] | null;
}

type Db = Pick<Prisma.TransactionClient, 'staff' | 'user'>;

const fits = (wanted: string, person: Doer) => {
  const want = wanted.trim().toLowerCase();
  return (
    person.role?.toLowerCase() === want ||
    (person.jobTitle ?? '').toLowerCase().includes(want) ||
    (person.skills ?? []).some((s) => s.toLowerCase() === want)
  );
};

export const asDoer = (staff: {
  title: string | null;
  skills: string[];
}): Doer => ({
  role: Role.STAFF,
  jobTitle: staff.title,
  skills: staff.skills,
});

/** Everyone who works at a desk. Read only when a stage names somebody. */
export async function teamOf(db: Db, tenantId: string): Promise<Doer[]> {
  const staff = await db.staff.findMany({
    where: { tenantId, status: 'ACTIVE' },
    select: { title: true, skills: true },
  });
  return staff.map(asDoer);
}

/**
 * Who a stage is for, or [] for anyone. A title that nobody on the team has is
 * ignored: a one-person practice must not get stuck waiting for "Nurse".
 */
export function stageFor(
  wanted: string[] | null | undefined,
  team: Doer[],
): string[] {
  return (wanted ?? []).filter((w) => team.some((p) => fits(w, p)));
}

/** Only staff at a desk are held to their own stages; the front desk and owners run the board. */
export function mayDo(person: Doer, forWhom: string[]): boolean {
  if (forWhom.length === 0) return true;
  if (person.role && person.role !== 'STAFF') return true;
  return forWhom.some((w) => fits(w, person));
}

interface OpenStage {
  status: string;
  stepOrder?: number;
  templateStep?: { allowedStaffRoles?: string[] | null } | null;
}

/** The stage a visit is at, or the one it waits for. Expects stages in order. */
export const stageAt = <T extends OpenStage>(steps: T[] | null | undefined) =>
  steps?.find((s) => s.status === 'ACTIVE') ??
  steps?.find((s) => s.status === 'QUEUED' || s.status === 'PENDING');

/** `id` is a user id, or a staff id for a desk that signs in with its own link. */
export async function doerOf(
  db: Db,
  tenantId: string,
  id: string,
): Promise<Doer> {
  const user = await db.user.findUnique({
    where: { id },
    select: { role: true, skills: true, email: true },
  });
  const staff = await db.staff.findFirst({
    where: {
      tenantId,
      OR: [
        { id },
        { userId: id },
        ...(user?.email ? [{ email: user.email }] : []),
      ],
    },
    select: { title: true, skills: true },
  });
  return {
    role: user?.role ?? 'STAFF',
    jobTitle: staff?.title,
    skills: [...(user?.skills ?? []), ...(staff?.skills ?? [])],
  };
}

/** Stops a member of staff from doing a stage that belongs to somebody else. */
export async function assertMayDo(
  db: Db,
  tenantId: string,
  id: string | null | undefined,
  wanted: string[] | null | undefined,
) {
  if (!wanted?.length || !id || id === 'SYSTEM' || id === 'CUSTOMER') return;
  const forWhom = stageFor(wanted, await teamOf(db, tenantId));
  if (mayDo(await doerOf(db, tenantId, id), forWhom)) return;
  throw new ForbiddenException(`This stage is for: ${forWhom.join(', ')}.`);
}

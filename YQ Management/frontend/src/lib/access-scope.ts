/** Service limits of a person: an empty list means no limit. */
export const inScope = (allowed: string[] | null | undefined, id?: string | null) =>
  !allowed?.length || (!!id && allowed.includes(id));

interface Person {
  role?: string | null;
  allowedLocationIds?: string[] | null;
  /** Says it exactly: limited to a list, which may be empty. */
  branchScope?: { all: boolean; locationIds: string[] } | null;
}

export const worksEverywhere = (person: Person | null | undefined): boolean =>
  ['SUPER_ADMIN', 'OWNER', 'ADMIN'].includes(person?.role ?? '') ||
  (person?.branchScope ? person.branchScope.all : !person?.allowedLocationIds?.length);

export const worksAt = (person: Person | null | undefined, locationId?: string | null): boolean =>
  worksEverywhere(person) ||
  (!!locationId && (person?.branchScope?.locationIds ?? person?.allowedLocationIds ?? []).includes(locationId));

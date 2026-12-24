/** Branch and service limits of a person: an empty list means no limit. */
export const inScope = (allowed: string[] | null | undefined, id?: string | null) =>
  !allowed?.length || (!!id && allowed.includes(id));

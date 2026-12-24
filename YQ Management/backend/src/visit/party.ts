/** The most people one ticket can be for. */
export const MAX_PARTY = 100;

/** "People with them" as a safe whole number, whatever the caller sent. */
export function companions(raw: unknown): number {
  const n = Math.floor(Number(raw));
  return n > 0 ? Math.min(n, MAX_PARTY - 1) : 0;
}

/**
 * How many times the price counts. A table for four is four people; a patient
 * who brings their mother is still one patient.
 */
export function pricedPeople(
  service: { asksPartySize?: boolean | null } | null | undefined,
  guests: unknown,
): number {
  return service?.asksPartySize ? 1 + companions(guests) : 1;
}

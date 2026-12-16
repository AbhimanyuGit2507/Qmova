/**
 * `POST /customer` hands back the existing record when the name and contact
 * match, with no flag to say so. A record older than a few minutes is that case.
 */
export function customerSavedMessage(
  record: { createdAt?: string } | null | undefined,
  now: number = Date.now(),
): string {
  const age = record?.createdAt ? now - Date.parse(record.createdAt) : 0;
  return age > 5 * 60_000 ? 'This customer already exists. No new record was added.' : 'Customer saved';
}

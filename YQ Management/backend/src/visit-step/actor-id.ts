/**
 * Actor ids can be the sentinels 'SYSTEM' or 'CUSTOMER' (self-service steps).
 * Those are not user rows: never write them into a staff/operator column.
 */
export function toUserId(actorId?: string | null): string | null {
  if (!actorId || actorId === 'SYSTEM' || actorId === 'CUSTOMER') return null;
  return actorId;
}

/**
 * Staff records and STAFF users describe the same people. A record whose login
 * is already listed is left out.
 */
export function mergeOnGroundStaff<T extends { id: string; userId?: string | null }>(users: T[], staff: T[]): T[] {
  const userIds = new Set(users.map((u) => u.id));
  return [...users, ...staff.filter((s) => !userIds.has(s.id) && !(s.userId && userIds.has(s.userId)))];
}

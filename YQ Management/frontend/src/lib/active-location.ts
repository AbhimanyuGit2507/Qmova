/** Which branch is active: the user's pick, else the saved one, else the role default. */
export function resolveActiveLocation(
  chosen: string | null,
  saved: string | null,
  allowedIds: readonly string[],
  isAdmin: boolean,
): string | null {
  if (chosen === 'all' || (chosen && allowedIds.includes(chosen))) return chosen;
  if (!allowedIds.length) return null;
  if (saved && (saved === 'all' ? isAdmin : allowedIds.includes(saved))) return saved;
  return isAdmin ? 'all' : allowedIds[0];
}

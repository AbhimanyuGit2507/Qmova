export interface HasDepartment {
  department?: string | null;
}

/** The departments in use, A to Z. */
export const departmentsOf = (services: HasDepartment[]): string[] =>
  [...new Set(services.map((s) => s.department?.trim()).filter((d): d is string => Boolean(d)))].sort((a, b) =>
    a.localeCompare(b),
  );

/**
 * Services under their department, those without one last. Fewer than two
 * departments is nothing to choose between, so then it is one unnamed group.
 */
export function groupByDepartment<T extends HasDepartment>(services: T[]): { name: string | null; services: T[] }[] {
  const names = departmentsOf(services);
  if (names.length < 2) return [{ name: null, services }];
  const without = services.filter((s) => !s.department?.trim());
  return [
    ...names.map((name) => ({ name, services: services.filter((s) => s.department?.trim() === name) })),
    ...(without.length ? [{ name: null, services: without }] : []),
  ];
}

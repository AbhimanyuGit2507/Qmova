import { useLocation } from '@/components/LocationContext';
import { locationZone } from '@/lib/branch-time';

/** Timezone of a record's branch, for showing staff the branch clock. */
export function useBranchZone(locationId?: string | null): string | undefined {
  const { allowedLocations, activeLocationId } = useLocation();
  return locationZone(allowedLocations, locationId, activeLocationId);
}

/** For day totals of a list: the clock of `locationId` or the selected branch, not of this device. */
export function useListZone(locationId?: string | null): string {
  return useBranchZone(locationId) ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

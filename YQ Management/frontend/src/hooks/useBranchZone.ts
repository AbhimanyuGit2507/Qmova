import { useLocation } from '@/components/LocationContext';
import { locationZone } from '@/lib/branch-time';

/** Timezone of a record's branch, for showing staff the branch clock. */
export function useBranchZone(locationId?: string | null): string | undefined {
  const { allowedLocations, activeLocationId } = useLocation();
  return locationZone(allowedLocations, locationId, activeLocationId);
}

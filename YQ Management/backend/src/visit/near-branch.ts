import { BadRequestException } from '@nestjs/common';
import { haversineKm, normalizeCustomerExperience } from '@yq/shared';
import { formatDistance } from '../common/distance';

/** Used when a branch does not set its own distance. The branch page says so too. */
export const DEFAULT_CHECKIN_METRES = 250;

interface Branch {
  name?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  checkinRadiusMeters?: number | null;
}

/**
 * Stops a check-in from home when the business asks for customers to be at the
 * branch. Without a map pin there is nothing to measure from, so it lets them in.
 */
export function assertNearBranch(
  customerExperience: unknown,
  branch: Branch | null | undefined,
  coords?: { latitude?: number; longitude?: number },
): void {
  const rules = normalizeCustomerExperience(customerExperience).geolocation;
  if (!rules?.enforceCheckinRadius) return;
  if (branch?.latitude == null || branch.longitude == null) return;

  if (coords?.latitude == null || coords.longitude == null)
    throw new BadRequestException(
      'Location permission is required to check in at this branch.',
    );

  const limit =
    branch.checkinRadiusMeters ||
    rules.checkinRadiusMeters ||
    DEFAULT_CHECKIN_METRES;
  const metres =
    haversineKm(
      coords.latitude,
      coords.longitude,
      branch.latitude,
      branch.longitude,
    ) * 1000;
  if (metres > limit)
    throw new BadRequestException(
      `You appear to be ${formatDistance(metres)} away from ${branch.name || 'the branch'}. Please move within ${formatDistance(limit)} to check in.`,
    );
}

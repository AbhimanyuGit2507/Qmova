import type { AuthenticatedRequest } from '../auth/types/auth.types';
import type { Actor } from './clinical-record.util';

/** Who to put on the record. A desk link has a staff member but no user account. */
export function actorOf(user: AuthenticatedRequest['user']): Actor {
  const { isDeskToken, staffId, userId } = user as typeof user & {
    isDeskToken?: boolean;
    staffId?: string;
  };
  return { userId: isDeskToken ? undefined : userId, staffId };
}

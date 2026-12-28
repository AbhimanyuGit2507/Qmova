import Link from 'next/link';
import { Lock } from 'lucide-react';
import { useAuth } from './AuthContext';
import { Notice } from './ui';

const WORDS = {
  locations: ['branch', 'branches'],
  services: ['service', 'services'],
  queues: ['line', 'lines'],
  staff: ['team member', 'team members'],
} as const;

/** Says when the plan has no room for more, and when a smaller plan has switched some off. */
export function QuotaWarningBanner({
  resourceType,
  frozenCount,
  limit,
  full = false,
}: {
  resourceType: keyof typeof WORDS;
  frozenCount: number;
  limit: number;
  /** The add button is switched off because the plan has no room left. */
  full?: boolean;
}) {
  const { user } = useAuth();
  const [one, many] = WORDS[resourceType];
  const frozen = frozenCount > 0;
  if (!frozen && !(full && limit > 0)) return null;

  const room = `Your plan has room for ${limit} ${limit === 1 ? one : many}.`;
  const canChoose = user?.role === 'ADMIN' || user?.role === 'OWNER';

  return (
    <Notice
      tone={frozen ? 'warning' : 'neutral'}
      icon={<Lock />}
      title={
        frozen ? `${frozenCount} ${frozenCount === 1 ? `${one} is` : `${many} are`} switched off` : undefined
      }
      action={
        canChoose && (
          <Link href="/dashboard/settings/billing" className="font-semibold underline underline-offset-2">
            See plans
          </Link>
        )
      }
    >
      {frozen
        ? `${room} The oldest stay on. Customers cannot use the ones that are off. Nothing is deleted.`
        : `${room} Choose a bigger plan to add more.`}
    </Notice>
  );
}

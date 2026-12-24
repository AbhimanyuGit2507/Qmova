import { Ban, UserCheck } from 'lucide-react';
import { sameName } from '@yq/shared';
import { Notice } from '@/components/ui';
import type { KnownCustomer } from '@/hooks/useKnownCustomers';

const digits = (v: string | null) => (v ?? '').replace(/\D/g, '').slice(-9);

const visits = (p: KnownCustomer) => {
  if (!p.visitCount) return 'no visits yet';
  const last = p.lastVisitAt
    ? `, last ${new Date(p.lastVisitAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
    : '';
  return `${p.visitCount} visit${p.visitCount === 1 ? '' : 's'}${last}`;
};

/** Tells the desk who is already on file, so nobody is added twice or mixed up. */
export function KnownCustomers({
  people,
  name,
  phone,
  onPick,
}: {
  people: KnownCustomer[];
  name: string;
  phone: string;
  onPick: (person: KnownCustomer) => void;
}) {
  const typed = name.trim();
  const same = phone
    ? people.find((p) => typed && digits(p.phone) === digits(phone) && sameName(p.name, typed))
    : undefined;

  if (same) {
    return same.isBlocked ? (
      <Notice tone="danger" icon={<Ban />} className="text-sm">
        {same.name} is blocked. Check with a manager first.
      </Notice>
    ) : (
      <p className="flex items-center gap-1.5 text-sm text-on-surface-variant">
        <UserCheck className="size-4 text-success" aria-hidden />
        On file: {same.name}, {visits(same)}
      </p>
    );
  }
  if (people.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-sm text-on-surface-variant">
        {phone ? (typed ? 'Others use this number. Is it one of them?' : 'On file with this number:') : 'Already on file?'}
      </p>
      <div className="flex flex-wrap gap-2">
        {people.slice(0, 4).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onPick(p)}
            className="min-h-11 cursor-pointer rounded-lg border border-border bg-card px-3 py-1.5 text-left text-sm hover:border-primary"
          >
            <span className="block font-medium text-on-surface">{p.name}</span>
            <span className="block text-xs text-on-surface-variant">
              {phone || !p.phone ? visits(p) : p.phone}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

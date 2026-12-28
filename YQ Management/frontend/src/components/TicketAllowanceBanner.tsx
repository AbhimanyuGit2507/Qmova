import Link from 'next/link';
import { useState } from 'react';
import { Ticket, X } from 'lucide-react';
import { usePlan } from '@/hooks/usePlan';
import { ticketAllowanceNote } from '@/lib/ticket-allowance';
import { useAuth } from './AuthContext';

/** Tells the team before the tickets of the day run out: after that, customers are turned away. */
export function TicketAllowanceBanner() {
  const { user } = useAuth();
  const plan = usePlan();
  const [hidden, setHidden] = useState(false);
  const canChoose = user?.role === 'ADMIN' || user?.role === 'OWNER';
  const note = plan.isLoading || plan.isUnknown || !plan.canAccess
    ? null
    : ticketAllowanceNote(plan.usage.tokensToday, plan.limits.maxTokens);
  if (!note || (hidden && !note.full)) return null;

  return (
    <div
      role={note.full ? 'alert' : 'status'}
      className={`flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b px-4 py-2 text-sm font-medium ${
        note.full ? 'border-danger/30 bg-danger-soft text-danger' : 'border-warning/30 bg-warning-soft text-warning'
      }`}
    >
      <span className="inline-flex items-center gap-2">
        <Ticket className="size-4 shrink-0" aria-hidden />
        {note.text}
      </span>
      {canChoose ? (
        <Link href="/dashboard/settings/billing" className="font-semibold underline underline-offset-2">
          See plans
        </Link>
      ) : (
        note.full && <span>Please tell the owner.</span>
      )}
      {!note.full && (
        <button type="button" aria-label="Hide this message" onClick={() => setHidden(true)} className="cursor-pointer rounded p-1">
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

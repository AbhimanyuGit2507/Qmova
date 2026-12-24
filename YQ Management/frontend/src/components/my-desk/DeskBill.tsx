import { useQuery } from '@tanstack/react-query';
import { canTakePayments } from '@yq/shared';
import { useAuth } from '@/components/AuthContext';
import { BillEditor, type VisitBill } from '@/components/visit-sheet/BillEditor';
import { useIndustry } from '@/hooks/useIndustry';
import { fetchApi } from '@/lib/api';
import { formatMinorCurrency } from '@/lib/currency';

/** The running bill, so the person doing the work can add a part or an extra. */
export function DeskBill({ visit }: { visit: AnyFixMe }) {
  const { user } = useAuth();
  const industry = useIndustry();
  const { data: bill } = useQuery({
    queryKey: ['visit-bill', visit.id, visit.balanceDue ?? null],
    queryFn: () => fetchApi(`/visits/${visit.id}/bill`) as Promise<VisitBill>,
  });
  // Counters and event gates rarely charge: no empty bill there.
  if (!bill || (!bill.items.length && ['banking', 'events'].includes(industry.id))) return null;

  return (
    <section aria-label="Bill" className="rounded-lg border border-border p-3">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-body-sm font-semibold">Bill</h3>
        <span className="font-bold tabular-nums">{formatMinorCurrency(bill.total, bill.currency)}</span>
      </div>
      <BillEditor visitId={visit.id} bill={bill} canEdit />
      {!canTakePayments(user) && bill.items.length > 0 && (
        <p className="mt-1 text-body-sm text-on-surface-variant">You can add to the bill. Only the front desk can lower it.</p>
      )}
    </section>
  );
}

import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { VisitBill } from '@/components/visit-sheet/BillEditor';
import { formatMinorCurrency } from '@/lib/currency';
import { tr } from '@/lib/i18n';
import { taxLabel } from '@/lib/tax-label';

interface TicketBillProps {
  /** Worked out by the server, so it is the amount the desk will ask for. */
  bill?: VisitBill | null;
  taxConfig?: AnyFixMe;
  /** A visit that will not go ahead asks for no more money. */
  closed?: boolean;
}

/** What the visit costs, what was paid and what is left. */
export function TicketBill({ bill, taxConfig, closed = false }: TicketBillProps) {
  const refunded = bill?.refunded ?? 0;
  if (!bill || (closed && bill.paid === 0 && refunded === 0) || (bill.total === 0 && bill.paid === 0 && bill.balanceDue === 0)) return null;
  const money = (n: number) => formatMinorCurrency(n, bill.currency);
  const owes = !closed && bill.balanceDue > 0;
  const state =
    refunded > 0 && !owes
      ? bill.paid > 0
        ? tr('Part refunded')
        : tr('Refunded')
      : null;
  const partPaid = owes && bill.paid > 0;
  const listItems = bill.items.length > 1 || bill.items.some((i) => i.quantity !== 1);

  return (
    <div className="mt-2.5 rounded-xl border border-border bg-surface-container-low p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-on-surface">{tr('Payment')}</span>
        <span
          className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
            owes ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success'
          }`}
        >
          {!owes && <CheckCircle2 className="size-3" aria-hidden />}
          {state ? state : partPaid ? tr('Part paid') : owes ? tr('Not paid') : tr('Paid')}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-on-surface-variant">
        {listItems &&
          bill.items.map((i, n) => (
            <React.Fragment key={n}>
              <dt>
                {i.name}
                {i.quantity !== 1 && ` × ${i.quantity}`}
              </dt>
              <dd className="text-right tabular-nums">{money(Math.round(i.quantity * i.unitPrice))}</dd>
            </React.Fragment>
          ))}
        {bill.tax > 0 && (
          <>
            <dt>{taxLabel(taxConfig)}</dt>
            <dd className="text-right tabular-nums">{money(bill.tax)}</dd>
          </>
        )}
        <dt className={partPaid ? '' : 'text-base font-semibold text-on-surface'}>{tr('Total')}</dt>
        <dd className={`text-right tabular-nums ${partPaid ? '' : 'text-lg font-bold text-on-surface'}`}>{money(bill.total)}</dd>
        {refunded > 0 && (
          <>
            <dt>{tr('Refunded')}</dt>
            <dd className="text-right tabular-nums">{money(refunded)}</dd>
          </>
        )}
        {partPaid && (
          <>
            <dt>{tr('Paid')}</dt>
            <dd className="text-right tabular-nums">{money(bill.paid)}</dd>
            <dt className="text-base font-semibold text-on-surface">{tr('Still to pay')}</dt>
            <dd className="text-right text-lg font-bold tabular-nums text-on-surface">{money(bill.balanceDue)}</dd>
          </>
        )}
      </dl>
    </div>
  );
}

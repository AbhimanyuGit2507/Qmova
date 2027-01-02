import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { formatMinorCurrency } from '@/lib/currency';
import { Button, Input } from '@/components/ui';

export interface BillItem {
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface VisitBill {
  currency: string;
  items: BillItem[];
  total: number;
  /** The tax inside or on top of the total. */
  tax: number;
  paid: number;
  /** What went back to the customer. */
  refunded?: number;
  balanceDue: number;
  /** "Cash", "Card, Online". */
  paidWith?: string;
  /** The customer has a pay link and has not paid with it yet. */
  askedToPayAt?: string | null;
}

interface Row {
  key: number;
  name: string;
  quantity: string;
  price: string;
}

let nextKey = 0;
const toRow = (i: BillItem): Row => ({
  key: nextKey++,
  name: i.name,
  quantity: String(i.quantity),
  price: (i.unitPrice / 100).toFixed(2),
});
const blank = (): Row => ({ key: nextKey++, name: '', quantity: '1', price: '' });
const cents = (r: Row) => Math.round((parseFloat(r.price) || 0) * 100);
const amount = (r: Row) => Math.round((parseFloat(r.quantity) || 0) * cents(r));

/** What the customer pays for, and a way to add parts, extra work or a discount. */
export function BillEditor({ visitId, bill, canEdit }: { visitId: string; bill: VisitBill; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<Row[] | null>(null);
  const money = (n: number) => formatMinorCurrency(n, bill.currency);

  const save = useMutation({
    mutationFn: (items: Row[]) =>
      fetchApi(`/invoice/visit/${visitId}`, {
        method: 'POST',
        body: JSON.stringify({
          lineItems: items.map((r) => ({ name: r.name.trim(), qty: Math.round((parseFloat(r.quantity) || 0) * 100) / 100, unitPrice: cents(r) })),
        }),
      }),
    onSuccess: async (next: AnyFixMe) => {
      await queryClient.invalidateQueries({ queryKey: ['visit-bill', visitId] });
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      setRows(null);
      toast.success(`Bill saved. ${money(next.balanceDue)} to pay.`);
    },
    onError: (e: AnyFixMe) => toast.error(e?.message || 'Could not save the bill'),
  });

  if (!rows) {
    return (
      <div>
        {bill.items.length === 0 ? (
          <p className="text-sm text-on-surface-variant">Nothing on the bill yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {bill.items.map((i, n) => (
              <li key={n} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 text-on-surface">
                  {i.name}
                  {i.quantity !== 1 && (
                    <span className="text-on-surface-variant"> ({i.quantity} at {money(i.unitPrice)})</span>
                  )}
                </span>
                <span className="shrink-0 tabular-nums text-on-surface">{money(Math.round(i.quantity * i.unitPrice))}</span>
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <Button size="sm" variant="ghost" className="-ml-2 mt-2" onClick={() => setRows([...bill.items.map(toRow), blank()])}>
            <Plus className="size-4" aria-hidden />
            Add or change items
          </Button>
        )}
      </div>
    );
  }

  const change = (key: number, patch: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  // A row nobody filled in is not an item.
  const filled = rows.filter((r) => r.name.trim() || r.price);
  const unnamed = filled.some((r) => !r.name.trim());

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (filled.length && !unnamed) save.mutate(filled);
      }}
    >
      {rows.map((r, n) => (
        <div key={r.key} className="grid grid-cols-[1fr_auto] items-center gap-2 border-b border-border pb-3">
          <Input
            aria-label={`Item ${n + 1} name`}
            placeholder="Item, part or extra work"
            value={r.name}
            autoFocus={!r.name && n === rows.length - 1}
            onChange={(e) => change(r.key, { name: e.target.value })}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Remove ${r.name || `item ${n + 1}`}`}
            onClick={() => setRows(rows.filter((x) => x.key !== r.key))}
          >
            <Trash2 className="size-4" />
          </Button>
          <div className="flex items-center gap-2 text-sm text-on-surface-variant">
            <Input
              aria-label={`Item ${n + 1} quantity`}
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              className="w-20 tabular-nums"
              value={r.quantity}
              onChange={(e) => change(r.key, { quantity: e.target.value })}
            />
            at
            <Input
              aria-label={`Item ${n + 1} price`}
              type="number"
              inputMode="decimal"
              step="0.01"
              placeholder="0.00"
              className="w-28 tabular-nums"
              value={r.price}
              onChange={(e) => change(r.key, { price: e.target.value })}
            />
          </div>
          <span className="text-right text-sm font-medium tabular-nums text-on-surface">{money(amount(r))}</span>
        </div>
      ))}
      <Button type="button" size="sm" variant="ghost" className="-ml-2 self-start" onClick={() => setRows([...rows, blank()])}>
        <Plus className="size-4" aria-hidden />
        Add another item
      </Button>
      {unnamed && <p className="text-sm text-danger">Give every item a name.</p>}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" onClick={() => setRows(null)} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" className="flex-1" loading={save.isPending} disabled={!filled.length || unnamed}>
          Save bill
        </Button>
      </div>
    </form>
  );
}

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Button, Input, Notice, Skeleton } from '@/components/ui';

interface BookRow {
  currency: string;
  monthlyPrice: number;
  annualPrice: number;
}

interface PriceBookResponse {
  base: BookRow;
  prices: BookRow[];
}

const toMajor = (minor: number) => (minor ? String(minor / 100) : '');
const toMinor = (major: string) => Math.round((Number(major) || 0) * 100);

export function PlanPriceBook({ planId }: { planId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['super-admin', 'plan-prices', planId],
    queryFn: () => fetchApi<PriceBookResponse>(`/super-admin/plans/${planId}/prices`),
  });
  if (isLoading || !data) return <Skeleton className="h-24 w-full" />;
  return <PriceBookEditor planId={planId} book={data} />;
}

function PriceBookEditor({ planId, book }: { planId: string; book: PriceBookResponse }) {
  const queryClient = useQueryClient();
  const key = ['super-admin', 'plan-prices', planId];
  const [rows, setRows] = useState<BookRow[]>(book.prices);

  const save = useMutation({
    mutationFn: () =>
      fetchApi<PriceBookResponse>(`/super-admin/plans/${planId}/prices`, {
        method: 'PUT',
        body: JSON.stringify({ prices: rows }),
      }),
    onSuccess: (res) => {
      if (res) {
        queryClient.setQueryData(key, res);
        setRows(res.prices);
      }
      queryClient.invalidateQueries({ queryKey: ['public-plans'] });
      toast.success('Price book saved');
    },
    onError: (err: Error) => toast.error(err.message || 'Could not save prices'),
  });

  const update = (i: number, patch: Partial<BookRow>) =>
    setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-on-surface">Local Currency Overrides</h3>
        <p className="text-xs text-on-surface-variant">
          The base currency ({book.base.currency}) applies everywhere else unless listed below.
        </p>
      </div>

      {rows.length === 0 && (
        <Notice tone="info">No currency overrides yet. Add a currency below to localize pricing.</Notice>
      )}

      {rows.map((row, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Currency code"
            value={row.currency}
            maxLength={3}
            onChange={(e) => update(i, { currency: e.target.value.toUpperCase() })}
            placeholder="USD"
            className="w-20 uppercase font-mono"
          />
          <Input
            aria-label={`Monthly price in ${row.currency || 'currency'}`}
            type="number"
            min={0}
            step="0.01"
            value={toMajor(row.monthlyPrice)}
            onChange={(e) => update(i, { monthlyPrice: toMinor(e.target.value) })}
            placeholder="Monthly"
            className="w-32"
          />
          <Input
            aria-label={`Annual price in ${row.currency || 'currency'}`}
            type="number"
            min={0}
            step="0.01"
            value={toMajor(row.annualPrice)}
            onChange={(e) => update(i, { annualPrice: toMinor(e.target.value) })}
            placeholder="Annual"
            className="w-32"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${row.currency || 'currency'}`}
            onClick={() => setRows((r) => r.filter((_, idx) => idx !== i))}
            className="text-danger hover:bg-danger-soft"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRows((r) => [...r, { currency: '', monthlyPrice: 0, annualPrice: 0 }])}
        >
          <Plus className="size-3.5" />
          <span>Add Currency</span>
        </Button>
        <Button type="button" size="sm" loading={save.isPending} onClick={() => save.mutate()}>
          Save Prices
        </Button>
      </div>
    </div>
  );
}

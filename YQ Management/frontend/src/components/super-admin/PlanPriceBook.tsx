import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  DEFAULT_REGIONAL_PRICES,
  REGIONAL_MARKETS,
  parseSignupPlan,
} from '@yq/shared';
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

const MARKET_BY_CURRENCY = new Map(REGIONAL_MARKETS.map((m) => [m.currency as string, m]));

function snapEnding(minorAmount: number, ending: number): number {
  const major = Math.max(0, Math.round(minorAmount / 100));
  const step = ending === 9 ? 10 : ending === 999 ? 1000 : 100;
  const base = Math.floor(major / step) * step;
  const snapped = base + ending > 0 ? base + ending : ending;
  return snapped * 100;
}

export function PlanPriceBook({ planId, planType }: { planId: string; planType?: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['super-admin', 'plan-prices', planId],
    queryFn: () => fetchApi<PriceBookResponse>(`/super-admin/plans/${planId}/prices`),
  });
  if (isLoading || !data) return <Skeleton className="h-24 w-full" />;
  return <PriceBookEditor planId={planId} planType={planType} book={data} />;
}

function PriceBookEditor({
  planId,
  planType,
  book,
}: {
  planId: string;
  planType?: string;
  book: PriceBookResponse;
}) {
  const queryClient = useQueryClient();
  const key = ['super-admin', 'plan-prices', planId];
  const [rows, setRows] = useState<BookRow[]>(book.prices);
  const tier = parseSignupPlan(planType);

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
      queryClient.invalidateQueries({ queryKey: ['plans'] });
      queryClient.invalidateQueries({ queryKey: ['public-plans'] });
      toast.success('Regional price book saved');
    },
    onError: (err: Error) => toast.error(err.message || 'Could not save prices'),
  });

  const update = (i: number, patch: Partial<BookRow>) =>
    setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));

  const loadPresets = () => {
    const defaults = tier
      ? DEFAULT_REGIONAL_PRICES[tier]
      : [
          { currency: 'INR', monthlyPrice: 399900, annualPrice: 3999000 },
          { currency: 'USD', monthlyPrice: 9900, annualPrice: 99000 },
          { currency: 'EUR', monthlyPrice: 8900, annualPrice: 89000 },
        ];
    const baseCode = book.base.currency.toUpperCase();
    setRows((prev) => {
      const merged = new Map(prev.map((row) => [row.currency.toUpperCase(), row]));
      for (const preset of defaults) {
        if (preset.currency !== baseCode && !merged.has(preset.currency)) {
          merged.set(preset.currency, { ...preset });
        }
      }
      return Array.from(merged.values());
    });
    toast.success('Added missing IN / US / EU regional defaults — click Save Prices to apply');
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-on-surface">Country &amp; Currency Pricing</h3>
          <p className="text-xs text-on-surface-variant">
            Base ({book.base.currency}) applies elsewhere. Prices are rounded whole units; server checkout enforces these amounts.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={loadPresets}>
          <Sparkles className="size-3.5" />
          <span>Load IN / US / EU</span>
        </Button>
      </div>

      {rows.length === 0 && (
        <Notice tone="info">
          No regional overrides yet. Load IN / US / EU presets or add a currency manually.
        </Notice>
      )}

      {rows.map((row, i) => {
        const market = MARKET_BY_CURRENCY.get(row.currency.toUpperCase());
        const endings = row.currency.toUpperCase() === 'INR' ? [99, 999] : [9, 49, 99];
        return (
          <div
            key={`${row.currency}-${i}`}
            className="rounded-lg border border-border bg-surface-container-low/50 p-3 space-y-2"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Input
                aria-label="Currency code"
                value={row.currency}
                maxLength={3}
                onChange={(e) => update(i, { currency: e.target.value.toUpperCase() })}
                placeholder="INR"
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
                className="ml-auto text-danger hover:bg-danger-soft"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-on-surface-variant">
              <span>
                {market
                  ? `${market.regionLabel} · ${market.taxLabel}`
                  : 'Custom currency override'}
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {endings.map((end) => (
                  <button
                    key={end}
                    type="button"
                    onClick={() => {
                      const snapped = snapEnding(row.monthlyPrice, end);
                      update(i, { monthlyPrice: snapped, annualPrice: snapped * 10 });
                    }}
                    className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] hover:bg-surface-container-high"
                  >
                    …{end}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => update(i, { annualPrice: row.monthlyPrice * 10 })}
                  className="rounded border border-border bg-card px-1.5 py-0.5 text-[10px] hover:bg-surface-container-high"
                >
                  10× yr
                </button>
              </div>
            </div>
          </div>
        );
      })}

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

import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';

export interface SeriesConfig {
  key: string;
  label: string;
  color: string;
  type?: 'area' | 'line' | 'bar';
  axis?: 'left' | 'right';
  formatValue?: (v: number) => string;
  defaultVisible?: boolean;
}

type ChartDatum = Record<string, string | number | boolean | undefined>;

interface MultiSeriesChartProps {
  data: ChartDatum[];
  previousData?: ChartDatum[];
  series: SeriesConfig[];
  height?: number;
  enablePreviousComparison?: boolean;
  previousCompareKey?: string;
}

interface TooltipPayloadEntry {
  dataKey?: string | number;
  name?: string;
  value?: number | string;
  color?: string;
}

function CustomTooltip({
  active,
  payload,
  label,
  seriesMap,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  seriesMap: Map<string, SeriesConfig>;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="min-w-[180px] rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs shadow-lg space-y-1.5">
      <p className="border-b border-border pb-1 font-semibold text-on-surface">{label}</p>
      {payload.map((entry) => {
        const isPrev = String(entry.dataKey).startsWith('__prev_');
        const baseKey = isPrev ? String(entry.dataKey).replace('__prev_', '') : String(entry.dataKey);
        const cfg = seriesMap.get(baseKey);
        const rawVal = Number(entry.value ?? 0);
        const formatted = cfg?.formatValue
          ? cfg.formatValue(rawVal)
          : rawVal.toLocaleString(undefined, { maximumFractionDigits: 2 });

        return (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-on-surface-variant">
              <span
                className="size-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || cfg?.color || '#0ea5e9' }}
              />
              <span>{isPrev ? `${cfg?.label || entry.name} (Prev)` : cfg?.label || entry.name}</span>
            </span>
            <span className="font-mono font-semibold text-on-surface tabular-nums">{formatted}</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Interactive multi-series comparison chart allowing operators to compare
 * multiple platform metrics and previous-period baselines on the same canvas.
 */
export function MultiSeriesChart({
  data,
  previousData = [],
  series,
  height = 300,
  enablePreviousComparison = true,
  previousCompareKey,
}: MultiSeriesChartProps) {
  const [visibleKeys, setVisibleKeys] = useState<string[]>(() => {
    const defaults = series.filter((s) => s.defaultVisible !== false).map((s) => s.key);
    return defaults.length > 0 ? defaults : series.slice(0, 2).map((s) => s.key);
  });
  const [showPrevPeriod, setShowPrevPeriod] = useState(false);

  const seriesMap = useMemo(() => new Map(series.map((s) => [s.key, s])), [series]);

  const compareKey = previousCompareKey || visibleKeys[0] || series[0]?.key;

  const mergedData = useMemo(() => {
    return (data || []).map((point, idx) => {
      if (!showPrevPeriod || !compareKey || !previousData[idx]) return point;
      return {
        ...point,
        [`__prev_${compareKey}`]: previousData[idx]?.[compareKey] ?? 0,
      };
    });
  }, [data, previousData, showPrevPeriod, compareKey]);

  const hasRightAxis = series.some(
    (s) => s.axis === 'right' && visibleKeys.includes(s.key),
  );

  const toggleKey = (key: string) => {
    setVisibleKeys((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      }
      return [...prev, key];
    });
  };

  return (
    <div className="space-y-3">
      {/* Interactive Series Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {series.map((s) => {
            const active = visibleKeys.includes(s.key);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggleKey(s.key)}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'border-border bg-surface-container text-on-surface'
                    : 'border-transparent bg-surface-container-low text-on-surface-variant opacity-60 hover:opacity-100',
                )}
              >
                <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>

        {enablePreviousComparison && previousData.length > 0 && compareKey && (
          <button
            type="button"
            onClick={() => setShowPrevPeriod((v) => !v)}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer',
              showPrevPeriod
                ? 'border-primary/40 bg-info-soft text-primary'
                : 'border-border bg-surface-container-low text-on-surface-variant hover:text-on-surface',
            )}
          >
            <span className="w-3 border-t-2 border-dashed border-current" />
            <span>Compare prev period</span>
          </button>
        )}
      </div>

      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={mergedData} margin={{ top: 8, right: hasRightAxis ? 8 : 8, left: -12, bottom: 0 }}>
            <defs>
              {series.map((s) => (
                <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={s.color} stopOpacity={0.22} />
                  <stop offset="95%" stopColor={s.color} stopOpacity={0.0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: 'var(--on-surface-variant)' }}
              dy={6}
            />
            <YAxis
              yAxisId="left"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: 'var(--on-surface-variant)' }}
              allowDecimals
            />
            {hasRightAxis && (
              <YAxis
                yAxisId="right"
                orientation="right"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: 'var(--on-surface-variant)' }}
              />
            )}
            <Tooltip
              content={<CustomTooltip seriesMap={seriesMap} />}
              isAnimationActive={false}
              cursor={{ stroke: 'var(--border)', strokeWidth: 1, strokeDasharray: '4 4' }}
            />

            {series.map((s) => {
              if (!visibleKeys.includes(s.key)) return null;
              const yAxisId = s.axis || 'left';
              if (s.type === 'bar') {
                return (
                  <Bar
                    key={s.key}
                    yAxisId={yAxisId}
                    dataKey={s.key}
                    name={s.label}
                    fill={s.color}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                );
              }
              if (s.type === 'line') {
                return (
                  <Line
                    key={s.key}
                    yAxisId={yAxisId}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={s.color}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                );
              }
              return (
                <Area
                  key={s.key}
                  yAxisId={yAxisId}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={2}
                  fill={`url(#grad-${s.key})`}
                  activeDot={{ r: 4 }}
                />
              );
            })}

            {showPrevPeriod && compareKey && (
              <Line
                yAxisId={seriesMap.get(compareKey)?.axis || 'left'}
                type="monotone"
                dataKey={`__prev_${compareKey}`}
                name={`${seriesMap.get(compareKey)?.label || compareKey} (Prev)`}
                stroke="#94a3b8"
                strokeWidth={1.75}
                strokeDasharray="5 4"
                dot={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { ArrowRight, CheckCircle2, Gift, Package, RotateCcw, ShoppingBag, SkipForward } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { StatusTone } from '@/lib/visit-status';
import { formatClock, getStepProgression, getSteps, isClosedState } from './helpers';
import { Section, type VisitTabProps } from './parts';
import { useNow } from './useNow';
import { useBranchZone } from '@/hooks/useBranchZone';

const stepTone = (status: string): StatusTone => {
  if (status === 'DONE' || status === 'COMPLETED') return 'success';
  if (status === 'ACTIVE' || status === 'IN_PROGRESS') return 'warning';
  if (status === 'SKIPPED') return 'info';
  return 'neutral';
};

/** Journey stages with timings, skip/undo-skip, entitlement and order summary. */
export function JourneyTab({ visit, controller }: VisitTabProps) {
  const tz = useBranchZone(visit.locationId);
  const steps = getSteps(visit);
  const now = useNow(1000);
  const closed = isClosedState(visit.currentState);
  const doneCount = steps.filter((s) => s.status === 'DONE' || s.status === 'COMPLETED').length;
  const prog = getStepProgression(visit);
  const [busyStep, setBusyStep] = useState<string | null>(null);

  const advance = async (stepId: string) => {
    setBusyStep(stepId);
    await controller.advanceStep(visit, stepId).catch(() => undefined);
    setBusyStep(null);
  };
  const redeem = async (stepId: string) => {
    setBusyStep(stepId);
    try {
      await fetchApi(`/visit-steps/${stepId}/redeem`, {
        method: 'POST',
        body: JSON.stringify({ quantity: 1, notes: 'Redeemed from visit drawer' }),
      });
      toast.success('Redeemed 1');
      controller.refresh(visit.id);
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Failed to redeem');
    } finally {
      setBusyStep(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <EntitlementSummary visit={visit} />
      <OrderSummary visit={visit} />

      <Section
        title={
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-success" />
            Stages ({doneCount}/{steps.length} done)
          </span>
        }
      >
        <ol className="flex flex-col gap-2">
          {steps.map((st, idx) => {
            const isDone = st.status === 'DONE' || st.status === 'COMPLETED';
            const isActive = st.status === 'ACTIVE' || st.status === 'IN_PROGRESS';
            const isSkipped = st.status === 'SKIPPED';
            const startTs = st.activatedAt || st.unlockedAt;
            const endTs = st.completedAt;
            let duration = '—';
            if (startTs && endTs) {
              const secs = Math.max(0, Math.floor((new Date(endTs).getTime() - new Date(startTs).getTime()) / 1000));
              duration = `${Math.floor(secs / 60)}m ${secs % 60}s`;
            } else if (isActive && startTs) {
              const secs = Math.max(0, Math.floor((now - new Date(startTs).getTime()) / 1000));
              duration = `${Math.floor(secs / 60)}m ${secs % 60}s in stage`;
            }
            const allowed = st.templateStep?.expectedDuration;
            const overran =
              allowed && startTs && endTs && new Date(endTs).getTime() - new Date(startTs).getTime() > allowed * 60000;
            const isOptional = st.templateStep?.isOptional;

            return (
              <li
                key={st.id || idx}
                className={cn(
                  'rounded-xl border p-3 text-xs',
                  isActive ? 'border-warning/40 bg-warning-soft' : 'border-border bg-surface-container-lowest',
                  !isActive && !isDone && !isSkipped && 'opacity-70',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-semibold text-on-surface">
                    {idx + 1}. {st.name}
                  </span>
                  <Badge tone={stepTone(st.status)} size="sm" className={isActive ? 'motion-safe:animate-pulse' : ''}>
                    {String(st.status).replace(/_/g, ' ').toLowerCase()}
                  </Badge>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-[11px] text-on-surface-variant">
                  <span>
                    Start: <strong className="text-on-surface">{startTs ? formatClock(startTs, tz) : '—'}</strong>
                  </span>
                  <span>
                    End:{' '}
                    <strong className="text-on-surface">{endTs ? formatClock(endTs, tz) : isActive ? 'Active now' : '—'}</strong>
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between border-t border-border pt-1.5 font-mono text-[11px] text-on-surface-variant">
                  <span>
                    Duration: <strong className={overran ? 'text-danger' : 'text-on-surface'}>{duration}</strong>
                  </span>
                  {allowed ? <span>Allowed: {allowed}m</span> : null}
                </div>

                {st.staffNotes && (
                  <p className="mt-2 rounded bg-surface-container px-2 py-1.5 text-[11px] italic text-on-surface-variant">
                    &ldquo;{st.staffNotes}&rdquo;
                  </p>
                )}

                {!closed && isActive && !visit.isToken && (
                  <div className="mt-2 flex flex-wrap justify-end gap-2">
                    {(st.type === 'COLLECTION' || st.templateStep?.type === 'COLLECTION') && (
                      <Button size="xs" variant="outline" loading={busyStep === st.id} onClick={() => redeem(st.id)}>
                        <Gift className="size-3.5" />
                        Redeem 1
                      </Button>
                    )}
                    <Button
                      size="xs"
                      loading={busyStep === st.id}
                      onClick={() => advance(st.id)}
                      title={prog.next ? `Finish this stage and move to ${prog.next.name}` : 'Finish this stage'}
                    >
                      <ArrowRight className="size-3.5" />
                      {prog.next && prog.current?.id === st.id ? `Next: ${prog.next.name}` : 'Mark done'}
                    </Button>
                  </div>
                )}

                {!closed && ((isActive && isOptional) || isSkipped) && !visit.isToken && (
                  <div className="mt-2 flex justify-end">
                    {isActive && isOptional && (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => controller.skipStep(visit.id, st.id)}
                        title="Skip this optional step"
                      >
                        <SkipForward className="size-3.5" />
                        Skip step
                      </Button>
                    )}
                    {isSkipped && (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => controller.revertStep(visit.id, st.id)}
                        title="Undo skip and make this step active again"
                      >
                        <RotateCcw className="size-3.5" />
                        Undo skip
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </Section>
    </div>
  );
}

function EntitlementSummary({ visit }: { visit: AnyFixMe }) {
  const step = getSteps(visit).find(
    (s) =>
      (s.templateStep?.type === 'COLLECTION' || s.quantityAllocated) &&
      s.status !== 'CANCELLED' &&
      s.status !== 'SKIPPED',
  );
  if (!step || !step.quantityAllocated) return null;
  const allocated = step.quantityAllocated || 0;
  const redeemed = step.quantityRedeemed || 0;
  const unit = step.templateStep?.entitlementUnit || 'units';
  const tone: StatusTone = redeemed >= allocated ? 'success' : redeemed > 0 ? 'warning' : 'neutral';

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-container px-3 py-2.5 text-sm">
      <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
        <Package className="size-4 text-primary" />
        Entitlement: <span className="text-on-surface normal-case tracking-normal">{allocated} {unit}</span>
      </span>
      <Badge tone={tone} size="sm" className="max-w-full font-mono whitespace-normal">
        {redeemed} / {allocated} {unit} collected
      </Badge>
    </div>
  );
}

function OrderSummary({ visit }: { visit: AnyFixMe }) {
  const orderStep = getSteps(visit).find(
    (s) =>
      (s.templateStep?.type === 'ORDER' || s.type === 'ORDER' || s.selectedItems) &&
      s.status !== 'CANCELLED' &&
      s.status !== 'SKIPPED',
  );
  const items: AnyFixMe[] = (orderStep?.selectedItems as AnyFixMe[]) || (visit.metadata?.selectedItems as AnyFixMe[]) || [];
  if (!orderStep && items.length === 0) return null;
  const currency = visit.service?.priceCurrency || 'ZAR';
  const totalCents =
    orderStep?.amountCharged ||
    visit.metadata?.menuTotal ||
    items.reduce((acc, i) => acc + (i.lineTotal || i.qty * i.unitPrice || 0), 0);

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-surface-container px-3 py-2.5 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          <ShoppingBag className="size-4 text-warning" />
          Order summary:{' '}
          <span className="text-on-surface normal-case tracking-normal">
            {items.length > 0 ? `${items.length} items` : 'Pending selection'}
          </span>
        </span>
        {totalCents > 0 && (
          <Badge tone="success" size="sm" className="font-mono">
            {currency} {(totalCents / 100).toFixed(2)}
          </Badge>
        )}
      </div>
      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {items.map((item, idx) => (
            <span
              key={item.itemId || idx}
              className="flex items-center gap-1 rounded-md border border-border bg-surface-container-lowest px-2 py-0.5 text-[11px] text-on-surface"
            >
              <span className="font-bold text-primary">{item.qty}×</span>
              <span>{item.name}</span>
              {item.unitPrice > 0 && (
                <span className="font-mono text-[10px] text-on-surface-variant">
                  ({((item.lineTotal ? item.lineTotal : item.qty * item.unitPrice) / 100).toFixed(2)})
                </span>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Check, Gift, Info, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { fetchSa, fetchApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Notice,
} from '@/components/ui';
import {
  computeExpiryPreview,
  formatMinorMoney,
  getErrorMessage,
  GrantMonthDuration,
  SaPlanRow,
  STANDARD_GRANT_MONTHS,
} from '@/lib/super-admin';

interface ComplimentaryGrantModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenant: {
    id: string;
    name: string;
    hasUsedTrial?: boolean;
    subscription?: { planId?: string | null } | null;
  } | null;
  onSuccess?: () => void;
}

export function ComplimentaryGrantModal({
  open,
  onOpenChange,
  tenant,
  onSuccess,
}: ComplimentaryGrantModalProps) {
  const queryClient = useQueryClient();
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [durationMonths, setDurationMonths] = useState<GrantMonthDuration>(1);
  const [isComplimentary, setIsComplimentary] = useState(true);
  const [reason, setReason] = useState('');
  const [renderBaseDate, setRenderBaseDate] = useState<Date>(() => new Date());

  const { data: plans = [], isLoading: plansLoading } = useQuery<SaPlanRow[]>({
    queryKey: ['super-admin-active-plans'],
    queryFn: () => fetchSa<SaPlanRow[]>('/super-admin/plans?status=ACTIVE', []),
    enabled: open,
  });

  const hasUsedTrial = Boolean(tenant?.hasUsedTrial);

  const isTrialPlan = (plan?: SaPlanRow | null) =>
    Boolean(
      plan &&
        ((plan.type || '').toUpperCase() === 'TRIAL' ||
          (plan.price === 0 && (plan.trialDays || 0) > 0)),
    );

  const defaultPlanId = useMemo(() => {
    const eligible = plans.filter((p) => !(hasUsedTrial && isTrialPlan(p)));
    const preferred =
      eligible.find((p) => p.id === tenant?.subscription?.planId) ||
      eligible.find((p) => !isTrialPlan(p)) ||
      eligible[0];
    return preferred?.id || '';
  }, [plans, hasUsedTrial, tenant]);

  const effectivePlanId = selectedPlanId || defaultPlanId;
  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === effectivePlanId) || null,
    [plans, effectivePlanId],
  );

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setRenderBaseDate(new Date());
    } else {
      setSelectedPlanId('');
      setDurationMonths(1);
      setIsComplimentary(true);
      setReason('');
    }
    onOpenChange(nextOpen);
  };

  const grantMutation = useMutation({
    mutationFn: () => {
      if (!tenant) throw new Error('No business selected');
      const trialTarget = isTrialPlan(selectedPlan);
      return fetchApi(`/super-admin/tenants/${tenant.id}/assign-plan`, {
        method: 'POST',
        body: JSON.stringify({
          planId: effectivePlanId,
          durationMonths: trialTarget ? undefined : durationMonths,
          isComplimentary,
          isFree: isComplimentary,
          reason: reason.trim() || undefined,
        }),
      });
    },
    onSuccess: () => {
      toast.success(`Granted ${selectedPlan?.name || 'plan'} to ${tenant?.name}`);
      queryClient.invalidateQueries({ queryKey: ['super-admin-tenants'] });
      if (tenant?.id) {
        queryClient.invalidateQueries({ queryKey: ['super-admin-tenant', tenant.id] });
      }
      handleOpenChange(false);
      onSuccess?.();
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, 'Failed to grant plan'));
    },
  });

  const selectedIsTrial = isTrialPlan(selectedPlan);
  const previewExpiry = useMemo(() => {
    if (selectedIsTrial) {
      return new Date(
        renderBaseDate.getTime() + (selectedPlan?.trialDays || 14) * 24 * 60 * 60 * 1000,
      );
    }
    return computeExpiryPreview(durationMonths, renderBaseDate);
  }, [selectedIsTrial, selectedPlan, durationMonths, renderBaseDate]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} size="md" flush>
      <DialogHeader onClose={() => handleOpenChange(false)}>
        <DialogTitle className="flex items-center gap-2">
          <Gift className="size-4 text-primary" />
          <span>Grant Subscription Plan</span>
        </DialogTitle>
        <DialogDescription>
          Assign a standard catalog plan to <strong className="text-on-surface">{tenant?.name}</strong> using fixed monthly terms.
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="space-y-5">
        {hasUsedTrial && (
          <Notice tone="info" icon={<Lock className="size-4 shrink-0" />}>
            This workspace has already used its one-time free trial. Trial plans are disabled; select a standard paid plan below with a complimentary month duration.
          </Notice>
        )}

        <Field label="Standard Plan Tier" required>
          {plansLoading ? (
            <div className="h-10 rounded-lg bg-surface-container animate-pulse" />
          ) : (
            <div className="space-y-2">
              {plans.map((plan) => {
                const trial = isTrialPlan(plan);
                const blocked = trial && hasUsedTrial;
                const active = effectivePlanId === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    disabled={blocked}
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors',
                      blocked
                        ? 'cursor-not-allowed border-border bg-surface-container-low opacity-50'
                        : active
                          ? 'cursor-pointer border-primary bg-info-soft/45'
                          : 'cursor-pointer border-border bg-card hover:bg-surface-container-low',
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-on-surface">{plan.name}</span>
                        {blocked && (
                          <Badge tone="warning" size="sm">
                            Trial already used
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-on-surface-variant">
                        {trial
                          ? `${plan.trialDays || 14}-day standard evaluation`
                          : `${formatMinorMoney(plan.price, plan.currency)}/mo standard rate`}
                      </p>
                    </div>
                    {active && !blocked && (
                      <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="size-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </Field>

        {!selectedIsTrial && (
          <Field label="Standard Complimentary Duration" required>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STANDARD_GRANT_MONTHS.map((m) => {
                const selected = durationMonths === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMonths(m)}
                    className={cn(
                      'rounded-lg border px-3 py-2 text-center text-xs font-medium transition-colors cursor-pointer',
                      selected
                        ? 'border-primary bg-info-soft text-primary font-semibold'
                        : 'border-border bg-surface-container-low text-on-surface-variant hover:text-on-surface',
                    )}
                  >
                    {m === 1 ? '1 Month' : `${m} Months`}
                  </button>
                );
              })}
            </div>
          </Field>
        )}

        <div className="flex items-center justify-between rounded-xl border border-border bg-surface-container-low px-3.5 py-2.5">
          <div>
            <p className="text-xs font-medium text-on-surface">Complimentary License (R0 / Waived)</p>
            <p className="text-[11px] text-on-surface-variant">Marks license as complimentary in billing telemetry</p>
          </div>
          <input
            type="checkbox"
            checked={isComplimentary}
            onChange={(e) => setIsComplimentary(e.target.checked)}
            className="size-4 accent-primary cursor-pointer"
          />
        </div>

        <Field label="Internal Note (Optional)">
          <Input
            placeholder="e.g. Launch partner grant, demo extension, enterprise pilot"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>

        <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant">
          <Info className="size-3.5 shrink-0 text-primary" />
          <span>
            Active until <strong className="text-on-surface">{format(previewExpiry, 'MMM d, yyyy')}</strong>
            {selectedIsTrial ? ' (Fixed trial window)' : ` (${durationMonths} mo standard term)`}
          </span>
        </div>
      </DialogBody>

      <DialogFooter>
        <Button variant="outline" onClick={() => handleOpenChange(false)}>
          Cancel
        </Button>
        <Button
          disabled={!effectivePlanId || (selectedIsTrial && hasUsedTrial)}
          loading={grantMutation.isPending}
          onClick={() => grantMutation.mutate()}
        >
          Confirm Plan Grant
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

import { ShieldCheck } from 'lucide-react';
import { resolvePlanTier } from '@yq/shared';
import { Badge, Button, Notice, Spinner } from '@/components/ui';
import {
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import type { CheckoutRequest } from './checkout';
import { PlanCard } from './PlanCard';
import { PlanPickerControls, paymentNote, usePlanPicker } from './PlanPickerControls';
import { isTrialPlan, type BillingPlan } from './plan-display';
import { useActivePlans } from './use-active-plans';

export type PlanChoice = Omit<CheckoutRequest, 'planId'>;

interface PlanSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPlan: (plan: BillingPlan, choice: PlanChoice) => void;
  /** The plan the workspace is on now, when it is paid and running. */
  currentPlanId?: string | null;
  /** True when a card already renews the current plan. */
  autoRenews?: boolean;
  /** Tier the owner picked on /pricing before sign-up; shown as "Your pick". */
  preferredTier?: string | null;
}

export function PlanSelectModal({
  isOpen,
  onClose,
  onSelectPlan,
  currentPlanId,
  autoRenews,
  preferredTier,
}: PlanSelectModalProps) {
  const picker = usePlanPicker();
  const { data: plans = [], isLoading } = useActivePlans(isOpen);
  const paidPlans = plans.filter((p) => !isTrialPlan(p));

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()} size="full" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>Choose your plan</DialogTitle>
        <DialogDescription>
          Compare limits and prices. A plan starts once your payment is confirmed.
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="space-y-5">
        <PlanPickerControls picker={picker} />

        {isLoading ? (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {paidPlans.map((plan) => {
              const isCurrent = plan.id === currentPlanId;
              const isPicked =
                !!preferredTier && resolvePlanTier(plan.name, plan.type) === preferredTier;
              return (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  interval={picker.interval}
                  currency={picker.currency}
                  highlight={isCurrent ? 'current' : isPicked ? 'picked' : undefined}
                  badge={
                    isCurrent ? (
                      <Badge tone="success" size="sm">
                        Current
                      </Badge>
                    ) : isPicked ? (
                      <Badge tone="info" size="sm">
                        Your pick
                      </Badge>
                    ) : null
                  }
                  action={
                    <Button
                      type="button"
                      block
                      variant={isCurrent ? 'outline' : 'default'}
                      disabled={isCurrent && autoRenews}
                      aria-label={isCurrent ? undefined : `Choose ${plan.name}`}
                      onClick={() =>
                        onSelectPlan(plan, {
                          billingInterval: picker.interval,
                          region: picker.region,
                          countryCode: picker.countryCode,
                        })
                      }
                    >
                      {!isCurrent
                        ? 'Choose this plan'
                        : autoRenews
                          ? 'Your plan'
                          : 'Pay for another period'}
                    </Button>
                  }
                />
              );
            })}
          </div>
        )}

        <Notice tone="info" icon={<ShieldCheck />}>
          {paymentNote(picker.region)}
        </Notice>
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

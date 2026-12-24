import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Lock } from 'lucide-react';
import { Button, Notice, Spinner } from '@/components/ui';
import {
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { fetchApi } from '../../lib/api';
import type { BillingPlan } from './plan-display';

type Excess = { excess: number };
interface DowngradePreview {
  queues: Excess;
  locations: Excess;
  services: Excess;
}

interface DowngradeWarningModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isSaving?: boolean;
  targetPlan: BillingPlan | null;
  /** When the paid period ends, already formatted. */
  endsOn?: string | null;
}

export function DowngradeWarningModal({
  isOpen,
  onClose,
  onConfirm,
  isSaving,
  targetPlan,
  endsOn,
}: DowngradeWarningModalProps) {
  const {
    data: preview,
    isFetching,
    isError,
  } = useQuery<DowngradePreview | null>({
    queryKey: ['downgrade-preview', targetPlan?.id],
    queryFn: () =>
      fetchApi(`/billing/workspace/subscription/downgrade-preview?planId=${targetPlan?.id}`),
    enabled: isOpen && !!targetPlan,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const over = preview
    ? (['queues', 'locations', 'services'] as const)
        .filter((key) => preview[key].excess > 0)
        .map((key) => {
          const n = preview[key].excess;
          return `${n} ${n === 1 ? key.slice(0, -1) : key}`;
        })
    : [];

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()} size="sm" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>Move to {targetPlan?.name}</DialogTitle>
        <DialogDescription>
          You keep your current plan until {endsOn || 'the end of the period you paid for'}. Then{' '}
          {targetPlan?.name} starts. You can undo this before that date.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {isFetching ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : isError ? (
          <Notice tone="warning">
            We could not check your usage against the new plan&apos;s limits.
          </Notice>
        ) : over.length > 0 ? (
          <Notice tone="warning" icon={<Lock />} title="You use more than this plan allows">
            Your newest {over.join(', ')} will be locked when the plan changes. Nothing is deleted.
            Remove some first, or upgrade later to unlock them.
          </Notice>
        ) : (
          <Notice tone="success" icon={<CheckCircle2 />}>
            Everything you use now fits in {targetPlan?.name}.
          </Notice>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Keep my plan
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={onConfirm}
          disabled={isFetching}
          loading={isSaving}
        >
          Book the change
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

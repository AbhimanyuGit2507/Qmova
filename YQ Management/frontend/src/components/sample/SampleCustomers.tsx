import { UsersRound } from 'lucide-react';
import { Button } from '@/components/ui';
import { useSampleCustomers } from '@/hooks/useSampleCustomers';

/** Stays on the queue for as long as sample customers are in it. */
export function SampleCustomersBar() {
  const { samples, remove } = useSampleCustomers();
  if (!samples) return null;
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-info/30 bg-info-soft px-3 py-2 text-sm text-on-surface">
      <span className="min-w-0 flex-1">
        You are looking at sample customers, marked “Sample”. They get no messages.
      </span>
      <Button size="sm" variant="outline" loading={remove.isPending} onClick={() => remove.mutate()}>
        Remove sample customers
      </Button>
    </div>
  );
}

/** For an empty queue: see it working before the first real customer. */
export function TrySampleCustomers() {
  const { canAdd, add } = useSampleCustomers();
  if (!canAdd) return null;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border bg-card px-3 py-3">
      <UsersRound className="size-5 shrink-0 text-on-surface-variant" aria-hidden />
      <p className="min-w-0 flex-1 basis-52 text-sm text-on-surface">
        <strong className="font-semibold">Nobody here yet.</strong> See how the queue works with a few made-up people. You
        can remove them any time.
      </p>
      <Button size="sm" loading={add.isPending} onClick={() => add.mutate()}>
        Try it with sample customers
      </Button>
    </div>
  );
}

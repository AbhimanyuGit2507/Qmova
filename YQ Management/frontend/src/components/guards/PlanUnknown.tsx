import { Button } from '@/components/ui';

/** Shown when the plan could not be loaded: never tell a paying customer to upgrade because of a bad connection. */
export function PlanUnknown({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-border p-8 text-center text-sm text-on-surface">
      Could not check your plan. Check your connection and try again.
      <Button size="sm" variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

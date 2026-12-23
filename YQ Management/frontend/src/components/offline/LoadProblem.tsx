import { CloudOff } from 'lucide-react';
import { Button, EmptyState } from '@/components/ui';
import { useConnected } from '@/lib/offline/store';

/** Shown in place of a list that could not be loaded, so it never looks like an empty one. */
export function LoadProblem({
  what,
  onRetry,
  retrying,
  className,
}: {
  /** "the queue", "customers" */
  what: string;
  onRetry: () => void;
  retrying?: boolean;
  className?: string;
}) {
  const connected = useConnected();
  return (
    <div role="alert" className={className}>
      <EmptyState
        icon={<CloudOff aria-hidden />}
        title={`Could not load ${what}`}
        description={
          connected
            ? 'Something went wrong on our side. This does not mean it is empty.'
            : 'There is no connection. This does not mean it is empty.'
        }
        action={
          <Button variant="outline" size="lg" onClick={onRetry} loading={retrying}>
            Try again
          </Button>
        }
      />
    </div>
  );
}

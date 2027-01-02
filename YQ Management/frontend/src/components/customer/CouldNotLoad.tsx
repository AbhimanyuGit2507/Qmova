import { WifiOff } from 'lucide-react';
import { tr } from '@/lib/i18n';
import { Button, EmptyState } from '@/components/ui';
import { CustomerPortalShell } from './CustomerPortalShell';

/** The server said no to this link, rather than not answering at all. */
export const isRefused = (err: unknown) => {
  const status = (err as { status?: number } | null)?.status ?? 0;
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
};

/** For a page that could not be fetched: what is wrong, and a way to go on. */
export function CouldNotLoad({ onRetry, busy }: { onRetry: () => void; busy?: boolean }) {
  return (
    <div role="alert" className="mx-auto w-full max-w-sm rounded-xl border border-border bg-card shadow-sm">
      <EmptyState
        icon={<WifiOff />}
        title={tr('We could not load this page')}
        description={tr('Check your connection and try again. Nothing you booked is lost.')}
        action={
          <Button size="touch" loading={busy} onClick={onRetry}>
            {tr('Try again')}
          </Button>
        }
      />
    </div>
  );
}

/** The same as a whole page, when not even the business is known. */
export function CouldNotLoadPage() {
  return (
    <CustomerPortalShell title={tr('We could not load this page')} mode="minimal" maxWidth="sm">
      <CouldNotLoad onRetry={() => window.location.reload()} />
    </CustomerPortalShell>
  );
}

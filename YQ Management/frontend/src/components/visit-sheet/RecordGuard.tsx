import type { ReactNode } from 'react';
import { CloudOff, Lock } from 'lucide-react';
import { Button, Dialog, DialogDescription, DialogTitle, EmptyState, Notice, Skeleton } from '@/components/ui';
import { changedParts } from '@/lib/clinical-record';
import type { SafeRecord } from '@/hooks/useSafeRecord';

/**
 * Wraps an editable record. The form appears only once the saved record was
 * read, and a clash with someone else's save is settled here.
 */
export function RecordGuard<F extends object>({
  record,
  what,
  describe,
  children,
}: {
  record: SafeRecord<F>;
  /** "clinical notes" */
  what: string;
  describe: (form: F) => { label: string; text: string }[];
  children: ReactNode;
}) {
  if (record.status === 'idle' || record.status === 'loading') {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  if (record.status === 'error') {
    const denied = record.errorStatus === 403;
    return (
      <div role="alert">
        <EmptyState
          icon={denied ? <Lock aria-hidden /> : <CloudOff aria-hidden />}
          title={denied ? `You do not have access to ${what}` : `Could not load ${what}`}
          description={
            denied
              ? 'Ask the owner of this workspace if you need it.'
              : 'There may already be saved text, so editing is off until it loads.'
          }
          action={
            denied ? undefined : (
              <Button variant="outline" size="lg" onClick={record.retry}>
                Try again
              </Button>
            )
          }
        />
      </div>
    );
  }

  const parts = record.conflict ? changedParts(record.form, record.conflict.form, describe) : [];
  return (
    <>
      {record.setAside && (
        <Notice
          tone="info"
          title="You are using the other version"
          className="mb-4"
          action={
            <Button size="sm" variant="outline" onClick={record.bringBack}>
              Bring mine back
            </Button>
          }
        >
          Your own text is still here until you save or close this page.
        </Notice>
      )}
      {record.restored && !record.conflict && (
        <Notice tone="info" className="mb-4">
          This is text you typed earlier and have not saved yet.
        </Notice>
      )}
      {children}

      {/* No onOpenChange: closing without choosing would leave the clash hidden. */}
      <Dialog open={Boolean(record.conflict)} size="lg" className="max-h-[88dvh] overflow-y-auto">
        <DialogTitle>Someone else changed these {what}</DialogTitle>
        <DialogDescription className="mt-1 text-sm">
          They saved while you were writing. Nothing of yours is saved yet. Choose which version to continue with.
        </DialogDescription>
        <div className="mt-4 space-y-4">
          {parts.length === 0 && <p className="text-sm">Both versions say the same.</p>}
          {parts.map((p) => (
            <section key={p.label}>
              <h4 className="mb-1.5 text-sm font-semibold text-on-surface">{p.label}</h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ['Yours, not saved', p.mine],
                    ['Theirs, saved', p.theirs],
                  ] as const
                ).map(([title, text]) => (
                  <div key={title} className="rounded-lg border border-border bg-surface-container-low p-3">
                    <p className="mb-1 text-xs font-semibold text-on-surface-variant">{title}</p>
                    <p className="whitespace-pre-wrap break-words text-sm text-on-surface">{text || 'Empty'}</p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={record.takeTheirs}>
            Use theirs, keep mine aside
          </Button>
          <Button onClick={record.keepMine}>Continue with mine</Button>
        </div>
        <p className="mt-2 text-right text-xs text-on-surface-variant">
          Continuing with yours replaces theirs only when you press Save.
        </p>
      </Dialog>
    </>
  );
}

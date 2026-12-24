import { useState } from 'react';
import { AlertTriangle, CloudUpload, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui';
import { ACTION_LABELS } from '@/lib/offline/action-queue';
import { freshnessMessage } from '@/lib/offline/messages';
import {
  dropAction,
  retryAction,
  useConnected,
  useQueuedActions,
  useScreenFreshness,
  type Freshness,
} from '@/lib/offline/store';
import { tr } from '@/lib/i18n';
import { syncNow } from '@/lib/offline/sync';

/** Persistent line at the top of a screen that is not showing live data. */
export function ConnectionBanner({
  freshness,
  text,
}: {
  freshness?: Freshness | null;
  /** Replaces the staff wording, for screens customers read. */
  text?: string;
}) {
  const connected = useConnected();
  const reported = useScreenFreshness();
  const [retrying, setRetrying] = useState(false);
  const fresh = freshness === undefined ? reported : freshness;
  const live = freshnessMessage(connected, fresh);
  if (!live) return null;
  const message = text ?? live;

  const retry = async () => {
    setRetrying(true);
    await syncNow();
    fresh?.retry();
    setRetrying(false);
  };

  return (
    <div
      role="status"
      data-testid="connection-banner"
      className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-warning/30 bg-warning-soft px-4 py-2 text-sm font-semibold text-warning"
    >
      <span className="inline-flex items-center gap-2">
        <WifiOff className="size-4 shrink-0" aria-hidden />
        {message}
      </span>
      <Button size="sm" variant="outline" onClick={retry} loading={retrying}>
        {tr('Try again')}
      </Button>
    </div>
  );
}

/** Actions taken without a connection: how many are waiting, and any the server refused. */
export function QueuedActionsBar() {
  const actions = useQueuedActions();
  const connected = useConnected();
  if (actions.length === 0) return null;
  const refused = actions.filter((a) => a.status === 'conflict');
  const waiting = actions.length - refused.length;

  return (
    <section
      aria-label="Changes not sent yet"
      data-testid="queued-actions"
      className="shrink-0 border-b border-border bg-card px-4 py-2 text-sm"
    >
      {waiting > 0 && (
        <p role="status" className="flex items-center gap-2 text-on-surface">
          <CloudUpload className="size-4 shrink-0 text-primary" aria-hidden />
          {waiting === 1 ? '1 change is' : `${waiting} changes are`} saved on this device
          {connected && refused.length === 0 ? ' and being sent.' : ' and will be sent when the connection is back.'}
        </p>
      )}
      {refused.length > 0 && (
        <ul className="mt-1 flex flex-col gap-2" role="alert">
          {refused.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-warning-soft px-3 py-2">
              <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden />
              <span className="min-w-0 flex-1 text-on-surface">
                <strong>
                  {ACTION_LABELS[a.type]} {a.label}
                </strong>{' '}
                was not applied. {a.problem}
              </span>
              <Button size="sm" variant="outline" onClick={() => dropAction(a.id)}>
                Leave as it is
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  retryAction(a.id);
                  void syncNow();
                }}
              >
                Try again
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

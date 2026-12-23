import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ExternalLink } from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import { loadFacebook, openSignup } from '../../../lib/whatsapp-signup';
import { Badge, Button, Field, Input, Notice, type StatusTone } from '../../ui';

export interface OfficialHealth {
  configured: boolean;
  valid: boolean;
  needsAttention: boolean;
  billingUrl: string;
  message?: string | null;
  error?: string;
  displayPhoneNumber?: string | null;
  verifiedName?: string | null;
  qualityRating?: string;
  messagingLimit?: string | null;
}

interface SignupConfig {
  enabled: boolean;
  appId?: string;
  configId?: string;
  graphVersion?: string;
}

interface ReadyMessage {
  name: string;
  body: string;
  status: string;
  reason: string | null;
}

interface ReadyMessages {
  connected: boolean;
  approved: number;
  total: number;
  templates: ReadyMessage[];
}

const QUALITY: Record<string, { label: string; tone: StatusTone }> = {
  GREEN: { label: 'Good', tone: 'success' },
  YELLOW: { label: 'Fair', tone: 'warning' },
  RED: { label: 'Poor', tone: 'danger' },
};

const APPROVAL: Record<string, { label: string; tone: StatusTone }> = {
  APPROVED: { label: 'Approved', tone: 'success' },
  PENDING: { label: 'Waiting for WhatsApp', tone: 'warning' },
  REJECTED: { label: 'Not approved', tone: 'danger' },
  PAUSED: { label: 'Paused by WhatsApp', tone: 'warning' },
  DISABLED: { label: 'Turned off by WhatsApp', tone: 'danger' },
  ERROR: { label: 'Could not be sent', tone: 'danger' },
  NOT_SUBMITTED: { label: 'Not sent yet', tone: 'neutral' },
};

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

const linkClass =
  'inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline';

export function OfficialWhatsApp({ health }: { health?: OfficialHealth | null }) {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
    void queryClient.invalidateQueries({ queryKey: ['whatsapp', 'meta'] });
    void queryClient.invalidateQueries({ queryKey: ['whatsapp-status'] });
  };

  if (!health?.configured) return <OfficialSetup onConnected={refresh} />;

  const quality = QUALITY[health.qualityRating || ''];
  return (
    <div className="space-y-5">
      {health.needsAttention && (
        <Notice tone="warning" title="Your WhatsApp needs attention">
          {health.error || health.message}
        </Notice>
      )}
      {health.valid && (
        <dl className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-surface-container-low p-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-on-surface-variant">Your number</dt>
            <dd className="mt-1 font-semibold text-on-surface">
              {health.displayPhoneNumber || 'Connected'}
            </dd>
            {health.verifiedName && (
              <dd className="text-on-surface-variant">Shown as {health.verifiedName}</dd>
            )}
          </div>
          <div>
            <dt className="text-on-surface-variant">Customer feedback</dt>
            <dd className="mt-1">
              <Badge dot size="sm" tone={quality?.tone || 'neutral'}>
                {quality?.label || 'Not rated yet'}
              </Badge>
            </dd>
          </div>
          {health.messagingLimit && (
            <div>
              <dt className="text-on-surface-variant">You can message up to</dt>
              <dd className="mt-1 font-semibold text-on-surface">{health.messagingLimit}</dd>
            </div>
          )}
        </dl>
      )}
      <p className="text-sm text-on-surface-variant">
        WhatsApp charges you directly for some messages.{' '}
        <a href={health.billingUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
          Add or check your payment method <ExternalLink className="size-3.5" />
        </a>
      </p>
      {health.valid ? (
        <ReadyMadeMessages />
      ) : (
        <OfficialSetup onConnected={refresh} reconnect />
      )}
    </div>
  );
}

function OfficialSetup({
  onConnected,
  reconnect,
}: {
  onConnected: () => void;
  reconnect?: boolean;
}) {
  const [showManual, setShowManual] = useState(false);
  const [wabaId, setWabaId] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [accessToken, setAccessToken] = useState('');

  const { data: config, isPending } = useQuery({
    queryKey: ['whatsapp', 'signup-config'],
    queryFn: () => fetchApi<SignupConfig>('/whatsapp/meta/signup-config'),
    staleTime: Infinity,
    retry: false,
  });

  useEffect(() => {
    if (config?.enabled && config.appId && config.graphVersion)
      loadFacebook(config.appId, config.graphVersion).catch(() => undefined);
  }, [config]);

  const connected = () => {
    toast.success('WhatsApp is connected. We are now setting up your messages.');
    onConnected();
  };

  const signup = useMutation({
    mutationFn: async () => {
      const sdk = await loadFacebook(config!.appId!, config!.graphVersion!);
      const result = await openSignup(sdk, config!.configId!);
      if (!result) return false;
      await fetchApi('/whatsapp/meta/embedded-signup', {
        method: 'POST',
        body: JSON.stringify(result),
      });
      return true;
    },
    onSuccess: (done) => {
      if (done) connected();
    },
    onError: (err) => toast.error(errorText(err, 'WhatsApp could not be connected.')),
  });

  const save = useMutation({
    mutationFn: () =>
      fetchApi('/whatsapp/meta/credentials', {
        method: 'POST',
        body: JSON.stringify({ wabaId, phoneNumberId, accessToken }),
      }),
    onSuccess: () => {
      setAccessToken('');
      connected();
    },
    onError: (err) => toast.error(errorText(err, 'WhatsApp could not be connected.')),
  });

  if (isPending) return null;
  const canSignup = Boolean(config?.enabled);

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-on-surface">
          {reconnect ? 'Connect again' : 'How to connect'}
        </h3>
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-on-surface">
          <li>
            Choose a phone number for your business. It should not be in use on the normal WhatsApp
            app.
          </li>
          {canSignup ? (
            <li>
              Press <strong>Connect with Facebook</strong> and follow the steps. You will confirm
              your business name and type in a code sent to that number.
            </li>
          ) : (
            <li>
              In{' '}
              <a
                href="https://business.facebook.com/wa/manage/home/"
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                WhatsApp Manager <ExternalLink className="size-3.5" />
              </a>
              , create your WhatsApp Business account and add the number. Then copy the three
              details below. Our support team can help with this step.
            </li>
          )}
          <li>Add a payment method in WhatsApp Manager. WhatsApp bills you directly.</li>
          <li>
            We send your ready-made messages to WhatsApp for approval. Until they are approved,
            customers are emailed instead when we have their address.
          </li>
        </ol>
      </div>

      {canSignup && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" size="lg" loading={signup.isPending} onClick={() => signup.mutate()}>
            Connect with Facebook
          </Button>
          <Button type="button" variant="link" onClick={() => setShowManual((open) => !open)}>
            I already have the account details
          </Button>
        </div>
      )}

      {(showManual || !canSignup) && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Field label="Business account ID" hint="A long number in WhatsApp Manager." required>
              <Input
                inputMode="numeric"
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
              />
            </Field>
            <Field label="Phone number ID" hint="Not the phone number itself." required>
              <Input
                inputMode="numeric"
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
              />
            </Field>
            <Field label="Access token" hint="Use one that does not expire. We store it encrypted." required>
              <Input
                type="password"
                autoComplete="off"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
              />
            </Field>
          </div>
          <Button type="submit" loading={save.isPending}>
            Check and connect
          </Button>
        </form>
      )}
    </div>
  );
}

function ReadyMadeMessages() {
  const queryClient = useQueryClient();
  const queryKey = ['whatsapp', 'meta', 'templates'];
  const { data } = useQuery({
    queryKey,
    queryFn: () => fetchApi<ReadyMessages>('/whatsapp/meta/templates'),
    refetchInterval: ({ state }) =>
      state.data && state.data.approved < state.data.total ? 30000 : false,
  });
  const sync = useMutation({
    mutationFn: () =>
      fetchApi<ReadyMessages>('/whatsapp/meta/templates/sync', { method: 'POST' }),
    onSuccess: (fresh) => {
      queryClient.setQueryData(queryKey, fresh);
      toast.success('Your messages are up to date.');
    },
    onError: (err) => toast.error(errorText(err, 'Your messages could not be updated.')),
  });
  if (!data?.connected) return null;

  return (
    <div className="space-y-3 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-on-surface">
            Ready-made messages: {data.approved} of {data.total} approved
          </h3>
          <p className="mt-0.5 text-sm text-on-surface-variant">
            WhatsApp must approve these before you can message someone who has not written to you in
            the last 24 hours. Until then we email them when we can.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={sync.isPending}
          onClick={() => sync.mutate()}
        >
          Set up and refresh
        </Button>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-primary">See every message</summary>
        <ul className="mt-3 divide-y divide-border">
          {data.templates.map((message) => {
            const approval = APPROVAL[message.status] || APPROVAL.PENDING;
            return (
              <li key={message.name} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-on-surface">
                    {message.body.replace(/\{\{(\w+)\}\}/g, (_, key: string) => `[${key.replace(/_/g, ' ')}]`)}
                  </p>
                  {message.reason && <p className="mt-1 text-danger">{message.reason}</p>}
                </div>
                <Badge size="sm" tone={approval.tone}>
                  {approval.label}
                </Badge>
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}

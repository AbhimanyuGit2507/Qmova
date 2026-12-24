import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import { AlertCircle, Copy, KeyRound, List, Plus, Trash2, Webhook } from 'lucide-react';
import { PremiumFeatureGate } from '../PremiumFeatureGate';
import { ConfirmModal } from '../modals/ConfirmModal';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Notice,
  Spinner,
  Switch,
} from '@/components/ui';

interface WebhookRow {
  id: string;
  url: string;
  active: boolean;
  signed: boolean;
  createdAt: string;
  lastDelivery: { status: string; responseStatus: number | null; createdAt: string } | null;
}

interface Delivery {
  id: string;
  event: string;
  status: string;
  attempts: number;
  responseStatus: number | null;
  error: string | null;
  createdAt: string;
}

const DELIVERY_LABEL: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  DELIVERED: { label: 'Delivered', tone: 'success' },
  PENDING: { label: 'Trying', tone: 'warning' },
  FAILED: { label: 'Failed', tone: 'danger' },
};

function DeliveryLog({ id }: { id: string }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['webhooks', id, 'deliveries'],
    queryFn: () => fetchApi<Delivery[]>(`/webhooks/${id}/deliveries?limit=20`),
  });
  if (isPending) return <Spinner />;
  if (isError) {
    return (
      <p role="alert" className="flex items-center gap-2 text-xs text-danger">
        Could not load the calls.
        <Button size="sm" variant="outline" onClick={() => void refetch()}>
          Try again
        </Button>
      </p>
    );
  }
  if (!data?.length) return <p className="text-xs text-on-surface-variant">No calls in the last 30 days.</p>;
  return (
    <ul className="space-y-2">
      {data.map((d) => {
        const state = DELIVERY_LABEL[d.status] ?? DELIVERY_LABEL.PENDING;
        return (
          <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant">
            <Badge tone={state.tone} size="sm">
              {state.label}
            </Badge>
            <span className="font-mono">{d.event}</span>
            <span>{new Date(d.createdAt).toLocaleString()}</span>
            {d.attempts > 1 && <span>{d.attempts} tries</span>}
            {d.error && <span className="text-danger">{d.error}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export default function WebhooksSettingsPage() {
  const queryClient = useQueryClient();
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookError, setWebhookError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; url: string } | null>(null);

  // The secret exists only in the answer to creating or replacing it.
  const [secret, setSecret] = useState<string | null>(null);
  const [openLog, setOpenLog] = useState<string | null>(null);
  const [pendingRotate, setPendingRotate] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['webhooks'],
    queryFn: () => fetchApi<WebhookRow[]>('/webhooks'),
  });

  const webhooks = data ?? [];

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['webhooks'] });
  const switchMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      fetchApi(`/webhooks/${id}`, { method: 'PATCH', body: JSON.stringify({ active }) }),
    onSuccess: refresh,
    onError: () => toast.error('Could not change the webhook'),
  });
  const rotateMutation = useMutation({
    mutationFn: (id: string) => fetchApi<{ secret: string }>(`/webhooks/${id}/rotate-secret`, { method: 'POST' }),
    onSuccess: (res) => {
      setSecret(res?.secret ?? null);
      void refresh();
    },
    onError: () => toast.error('Could not make a new secret'),
  });
  const copySecret = async () => {
    try {
      await navigator.clipboard.writeText(secret ?? '');
      toast.success('Secret copied');
    } catch {
      toast.error('Copy failed. Select the secret and copy it by hand.');
    }
  };

  const addWebhookMutation = useMutation({
    mutationFn: (url: string) =>
      fetchApi<{ secret: string }>('/webhooks', {
        method: 'POST',
        body: JSON.stringify({ url }),
      }),
    onSuccess: (res) => {
      setSecret(res?.secret ?? null);
      setWebhookUrl('');
      setWebhookError(null);
      queryClient.invalidateQueries({ queryKey: ['webhooks'] });
      toast.success('Webhook added');
    },
    onError: (err: unknown) => {
      setWebhookError(err instanceof Error ? err.message : 'The webhook was not added. Please try again.');
      toast.error('The webhook was not added. Please try again.');
    },
  });

  const deleteWebhookMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/webhooks/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['webhooks'] });
      toast.success('Webhook removed');
    },
    onError: () => toast.error('The webhook was not removed. Please try again.'),
  });

  const handleAddWebhook = (e: React.FormEvent) => {
    e.preventDefault();
    setWebhookError(null);
    if (!webhookUrl) return;

    try {
      new URL(webhookUrl);
    } catch {
      setWebhookError('Please enter a valid URL (e.g., https://example.com/webhook)');
      return;
    }

    addWebhookMutation.mutate(webhookUrl);
  };

  return (
    <PremiumFeatureGate
      featureKey="crmWebhooks"
      featureName="Webhook Integrations"
      description="Tell another system when a visit changes."
    >
      <SectionCard>
        <SectionCardHeader
          icon={<Webhook strokeWidth={1.75} />}
          title="Webhooks"
          description="Tell another system when a visit changes. Each call holds the customer's name and contact details, never clinical notes."
        />
        <SectionCardBody className="space-y-6">
          <form onSubmit={handleAddWebhook} className="space-y-2">
            <Field label="Web address of the other system" error={webhookError || undefined}>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Input
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => {
                    setWebhookUrl(e.target.value);
                    setWebhookError(null);
                  }}
                  placeholder="https://your-api.com/webhook"
                  aria-invalid={!!webhookError}
                  className="flex-1 font-mono text-[13px]"
                />
                <Button
                  type="submit"
                  size="default"
                  disabled={!webhookUrl}
                  loading={addWebhookMutation.isPending}
                >
                  <Plus className="size-4" strokeWidth={1.75} />
                  Add webhook
                </Button>
              </div>
            </Field>
            {webhookError && (
              <p className="flex items-center gap-1.5 text-xs text-danger">
                <AlertCircle className="size-3.5" />
                {webhookError}
              </p>
            )}
          </form>

          {secret && (
            <Notice
              tone="success"
              title="Copy the signing secret now. It won't be shown again."
              action={
                <Button size="sm" variant="secondary" onClick={() => void copySecret()}>
                  <Copy className="size-4" /> Copy
                </Button>
              }
            >
              <p>Your system uses it to check that a call really comes from us.</p>
              <code className="mt-1 block break-all rounded-md bg-surface-container px-2 py-1 font-mono text-xs">{secret}</code>
              <button type="button" className="mt-2 text-xs font-medium underline" onClick={() => setSecret(null)}>
                I&apos;ve saved it
              </button>
            </Notice>
          )}

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-outline">
              Your webhooks
            </h3>

            {isLoading ? (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            ) : isError ? (
              <p role="alert" className="flex items-center gap-2 text-sm text-danger">
                Could not load your webhooks.
                <Button size="sm" variant="outline" onClick={() => void refetch()}>
                  Try again
                </Button>
              </p>
            ) : webhooks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface-container-low/40">
                <EmptyState
                  icon={<Webhook />}
                  title="No webhooks yet"
                  description="Add the web address of the other system above. It must start with https."
                />
              </div>
            ) : (
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                {webhooks.map((webhook) => (
                  <div key={webhook.id} className="bg-card">
                  <div
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-mono text-[13px] font-medium text-on-surface">
                        {webhook.url}
                      </p>
                      <div className="flex items-center gap-2">
                        <Badge tone={webhook.active ? 'success' : 'neutral'} size="sm" dot>
                          {webhook.active ? 'On' : 'Off'}
                        </Badge>
                        {webhook.active && webhook.lastDelivery?.status === 'FAILED' && (
                          <Badge tone="danger" size="sm">
                            Last call failed
                          </Badge>
                        )}
                        {!webhook.signed && <span className="text-xs text-warning">Not signed: make a new secret</span>}
                        <span className="text-xs text-on-surface-variant">
                          Added {new Date(webhook.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                    <Switch
                      checked={webhook.active}
                      disabled={switchMutation.isPending}
                      onCheckedChange={(active) => switchMutation.mutate({ id: webhook.id, active })}
                      aria-label={`Send calls to ${webhook.url}`}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-expanded={openLog === webhook.id}
                      aria-label={`Recent calls to ${webhook.url}`}
                      onClick={() => setOpenLog(openLog === webhook.id ? null : webhook.id)}
                    >
                      <List className="size-4" strokeWidth={1.75} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`New signing secret for ${webhook.url}`}
                      onClick={() => setPendingRotate(webhook.id)}
                    >
                      <KeyRound className="size-4" strokeWidth={1.75} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setPendingDelete({ id: webhook.id, url: webhook.url })}
                      disabled={deleteWebhookMutation.isPending}
                      aria-label={`Delete webhook ${webhook.url}`}
                      className="text-outline hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="size-4" strokeWidth={1.75} />
                    </Button>
                    </div>
                  </div>
                  {openLog === webhook.id && (
                    <div className="border-t border-border px-4 py-3">
                      <DeliveryLog id={webhook.id} />
                    </div>
                  )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </SectionCardBody>
      </SectionCard>
      <ConfirmModal
        isOpen={Boolean(pendingRotate)}
        onClose={() => setPendingRotate(null)}
        onConfirm={() => {
          if (pendingRotate) rotateMutation.mutate(pendingRotate);
          setPendingRotate(null);
        }}
        title="Make a new signing secret?"
        description="The current secret stops working at once. Update the receiving system with the new one."
        confirmText="Make new secret"
        isLoading={rotateMutation.isPending}
      />
      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteWebhookMutation.mutate(pendingDelete.id);
          setPendingDelete(null);
        }}
        title="Remove this webhook?"
        description={
          pendingDelete
            ? `Events will stop being delivered to ${pendingDelete.url}.`
            : ''
        }
        confirmText="Remove webhook"
        variant="danger"
        isLoading={deleteWebhookMutation.isPending}
      />
    </PremiumFeatureGate>
  );
}

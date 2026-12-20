import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import { Plus, Trash2, AlertCircle, Webhook } from 'lucide-react';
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
  Spinner,
} from '@/components/ui';

export default function WebhooksSettingsPage() {
  const queryClient = useQueryClient();
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookError, setWebhookError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; url: string } | null>(null);

  const { data: webhooks = [], isLoading } = useQuery({
    queryKey: ['webhooks'],
    queryFn: () => fetchApi('/webhooks'),
  });

  const addWebhookMutation = useMutation({
    mutationFn: (url: string) =>
      fetchApi('/webhooks', {
        method: 'POST',
        body: JSON.stringify({ url }),
      }),
    onSuccess: () => {
      setWebhookUrl('');
      setWebhookError(null);
      queryClient.invalidateQueries({ queryKey: ['webhooks'] });
      toast.success('Webhook added successfully');
    },
    onError: (err: unknown) => {
      setWebhookError(err instanceof Error ? err.message : 'Failed to add webhook');
      toast.error('Failed to add webhook');
    },
  });

  const deleteWebhookMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/webhooks/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['webhooks'] });
      toast.success('Webhook deleted successfully');
    },
    onError: () => toast.error('Failed to delete webhook'),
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
      description="Connect external systems and automate workflows using secure webhook events."
    >
      <SectionCard>
        <SectionCardHeader
          icon={<Webhook strokeWidth={1.75} />}
          title="Developer Webhooks"
          description="Receive real-time HTTP POST notifications for queue events."
        />
        <SectionCardBody className="space-y-6">
          <form onSubmit={handleAddWebhook} className="space-y-2">
            <Field label="Endpoint URL" error={webhookError || undefined}>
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
                  Add Webhook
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

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-outline">
              Active Webhooks
            </h3>

            {isLoading ? (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            ) : webhooks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface-container-low/40">
                <EmptyState
                  icon={<Webhook />}
                  title="No webhooks configured"
                  description="Add an HTTPS endpoint above to subscribe to live visit and queue events."
                />
              </div>
            ) : (
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                {webhooks.map((webhook: { id: string; url: string; createdAt: string }) => (
                  <div
                    key={webhook.id}
                    className="flex flex-col gap-3 bg-card p-4 transition-colors hover:bg-surface-container-low/50 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-mono text-[13px] font-medium text-on-surface">
                        {webhook.url}
                      </p>
                      <div className="flex items-center gap-2">
                        <Badge tone="success" size="sm" dot>
                          Active
                        </Badge>
                        <span className="text-xs text-on-surface-variant">
                          Added {new Date(webhook.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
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
                ))}
              </div>
            )}
          </div>
        </SectionCardBody>
      </SectionCard>
      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteWebhookMutation.mutate(pendingDelete.id);
          setPendingDelete(null);
        }}
        title="Remove webhook endpoint?"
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

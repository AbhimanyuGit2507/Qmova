import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertCircle, Bell, Edit3, ExternalLink, Mail, MessageSquare, Moon, Receipt } from 'lucide-react';
import {
  CUSTOMER_MESSAGES,
  MESSAGE_GROUPS,
  WHATSAPP_PER_VISIT,
  emailIsBackup,
  messageChannels,
  type CustomerMessage,
  type MessageChannels,
  type MessageOverrides,
  type MessageWording,
} from '@yq/shared';
import { fetchApi } from '@/lib/api';
import {
  Badge,
  Button,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
  Switch,
} from '../../ui';
import { MessageEditor } from './MessageEditor';

type Channel = 'webPush' | 'email' | 'whatsapp';
const CHANNELS: { id: Channel; label: string; icon: typeof Bell }[] = [
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'webPush', label: 'Phone alert', icon: Bell },
];

/** Where each message to a customer goes, and what it says. */
export default function CustomerMessages() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<CustomerMessage | null>(null);

  const { data: matrix, isLoading: loadingMatrix } = useQuery<AnyFixMe>({
    queryKey: ['communication', 'matrix'],
    queryFn: () => fetchApi('/communication/matrix'),
  });

  const { data: own } = useQuery<Record<string, Partial<MessageWording>> | null>({
    queryKey: ['communication', 'messages'],
    queryFn: () => fetchApi('/communication/messages'),
  });

  const { data: tenant } = useQuery<AnyFixMe>({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    staleTime: 60_000,
  });

  const { data: emailSettings } = useQuery<AnyFixMe>({
    queryKey: ['communication', 'email', 'settings'],
    queryFn: () => fetchApi('/communication/email/settings'),
    staleTime: 60_000,
  });

  const saveMatrixMutation = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      fetchApi('/communication/matrix', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (_, sent) => {
      queryClient.setQueryData(['communication', 'matrix'], (old: AnyFixMe) => ({ ...old, ...sent }));
      toast.success('Saved');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not save. Try again.'),
  });

  if (loadingMatrix || !matrix) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  const overrides: MessageOverrides = matrix.eventOverrides ?? {};
  const rules = matrix.waterfallRules ?? {};
  const saveRule = (patch: Record<string, unknown>) =>
    saveMatrixMutation.mutate({ waterfallRules: { ...rules, ...patch } });
  const costSaver = matrix.waterfallRules?.skipWhatsAppIfTabActive !== false;
  const autoSendInvoice = matrix.autoSendInvoice !== false;
  const quietHoursEnabled = matrix.quietHours?.enabled ?? false;
  const quietStart = matrix.quietHours?.startLocalTime || '20:00';
  const quietEnd = matrix.quietHours?.endLocalTime || '07:30';

  const whatsappConnected = Boolean(tenant?.whatsappConnected);
  const emailPaused = Boolean(emailSettings?.isEmailPaused);
  const emailModeLabel =
    emailSettings?.senderMode === 'CUSTOM_SMTP'
      ? 'Your own mail server'
      : emailSettings?.senderMode === 'CUSTOM_DOMAIN'
        ? 'Your own domain'
        : emailSettings?.senderMode === 'CUSTOM_EMAIL'
          ? 'Your own address'
          : 'Sent by Qmova in your name';

  const setChannels = ({ event }: CustomerMessage, patch: Partial<MessageChannels>) =>
    saveMatrixMutation.mutate({
      eventOverrides: {
        ...overrides,
        [event]: { channels: { ...messageChannels(matrix, event), ...patch } },
      },
    });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-info">
              <Bell className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-on-surface">Phone alerts</p>
              <p className="text-xs text-on-surface-variant">Free. For customers who allow them on their ticket page</p>
            </div>
          </div>
          <Badge tone="success" size="sm">Ready</Badge>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info">
              <Mail className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-on-surface">Email</p>
              <p className="truncate text-xs text-on-surface-variant">
                {emailPaused ? 'Paused' : emailModeLabel}
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/settings/integrations?tab=email"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
          >
            {emailPaused ? 'Resume' : 'Setup'}
            <ExternalLink className="size-3" />
          </Link>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                whatsappConnected ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
              }`}
            >
              <MessageSquare className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-on-surface">WhatsApp</p>
              <p className="truncate text-xs text-on-surface-variant">
                {whatsappConnected
                  ? tenant?.whatsappProvider === 'META_CLOUD'
                    ? 'Official WhatsApp Business'
                    : 'Linked by QR code (unofficial)'
                  : 'Not connected. Customers get email instead'}
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/settings/integrations?tab=whatsapp"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
          >
            {whatsappConnected ? 'Manage' : 'Connect'}
            <ExternalLink className="size-3" />
          </Link>
        </div>
      </div>

      <SectionCard>
        <SectionCardHeader
          title="Rules for all messages"
          description="Below you choose where each message goes and what it says."
        />
        <SectionCardBody className="p-0">
          <ul className="divide-y divide-border">
            <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-on-surface">No WhatsApp while the ticket is open</p>
                <p className="text-xs text-on-surface-variant">
                  When you call a customer who is looking at their ticket, the ticket itself tells them.
                </p>
              </div>
              <Switch
                checked={costSaver}
                disabled={saveMatrixMutation.isPending}
                onCheckedChange={(next) =>
                  saveRule({ skipWhatsAppIfTabActive: next })
                }
                aria-label="No WhatsApp while the ticket is open"
              />
            </li>

            <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-on-surface">Only urgent messages on WhatsApp</p>
                <p className="text-xs text-on-surface-variant">
                  Your turn, forms and payments. Everything else goes by email.
                </p>
              </div>
              <Switch
                checked={Boolean(rules.onlyUrgentWhatsApp)}
                disabled={saveMatrixMutation.isPending}
                onCheckedChange={(next) => saveRule({ onlyUrgentWhatsApp: next })}
                aria-label="Only urgent messages on WhatsApp"
              />
            </li>

            <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-on-surface">Most WhatsApp messages for one visit</p>
                <p className="text-xs text-on-surface-variant">
                  Urgent messages always go out. 0 means no limit.
                </p>
              </div>
              <Input
                key={String(rules.maxWhatsAppPerVisit)}
                type="number"
                min={0}
                max={50}
                defaultValue={rules.maxWhatsAppPerVisit ?? WHATSAPP_PER_VISIT}
                onBlur={(e) => {
                  const next = Math.min(50, Math.max(0, Math.round(Number(e.target.value) || 0)));
                  if (next !== (rules.maxWhatsAppPerVisit ?? WHATSAPP_PER_VISIT)) saveRule({ maxWhatsAppPerVisit: next });
                }}
                className="w-20 text-center tabular-nums"
                aria-label="Most WhatsApp messages for one visit"
              />
            </li>

            <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Receipt className="size-3.5 text-primary" />
                  <p className="text-sm font-medium text-on-surface">Send the receipt by itself</p>
                </div>
                <p className="text-xs text-on-surface-variant">
                  The customer gets the receipt as soon as a payment is recorded.
                </p>
              </div>
              <Switch
                checked={autoSendInvoice}
                disabled={saveMatrixMutation.isPending}
                onCheckedChange={(next) =>
                  saveMatrixMutation.mutate({ autoSendInvoice: next })
                }
                aria-label="Send the receipt by itself"
              />
            </li>

            <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Moon className="size-3.5 text-on-surface-variant" />
                  <p className="text-sm font-medium text-on-surface">Quiet hours</p>
                </div>
                <p className="text-xs text-on-surface-variant">
                  No reminders in these hours, in each branch&apos;s own time. &ldquo;Your turn&rdquo; still goes out.
                </p>
              </div>
              <div className="flex items-center gap-3">
                {quietHoursEnabled && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <Input
                      type="time"
                      value={quietStart}
                      onChange={(e) =>
                        saveMatrixMutation.mutate({
                          quietHours: {
                            ...matrix.quietHours,
                            enabled: true,
                            startLocalTime: e.target.value,
                            endLocalTime: quietEnd,
                          },
                        })
                      }
                      className="h-8 w-28 text-xs"
                      aria-label="Quiet hours start"
                    />
                    <span className="text-on-surface-variant">to</span>
                    <Input
                      type="time"
                      value={quietEnd}
                      onChange={(e) =>
                        saveMatrixMutation.mutate({
                          quietHours: {
                            ...matrix.quietHours,
                            enabled: true,
                            startLocalTime: quietStart,
                            endLocalTime: e.target.value,
                          },
                        })
                      }
                      className="h-8 w-28 text-xs"
                      aria-label="Quiet hours end"
                    />
                  </div>
                )}
                <Switch
                  checked={quietHoursEnabled}
                  disabled={saveMatrixMutation.isPending}
                  onCheckedChange={(next) =>
                    saveMatrixMutation.mutate({
                      quietHours: {
                        ...matrix.quietHours,
                        enabled: next,
                        startLocalTime: quietStart,
                        endLocalTime: quietEnd,
                      },
                    })
                  }
                  aria-label="Quiet hours"
                />
              </div>
            </li>
          </ul>
        </SectionCardBody>
      </SectionCard>

      <div className="space-y-5">
        {MESSAGE_GROUPS.map((group) => {
          return (
            <SectionCard key={group.id}>
              <SectionCardHeader
                title={group.label}
                description={group.hint}
              />
              <SectionCardBody className="p-0">
                <ul className="divide-y divide-border">
                  {CUSTOMER_MESSAGES.filter((m) => m.group === group.id).map((message) => {
                    const channels = messageChannels(matrix, message.event);
                    const isOn = CHANNELS.some((ch) => channels[ch.id]);
                    const customized = Object.values(own?.[message.event] ?? {}).some(Boolean);

                    return (
                      <li
                        key={message.event}
                        className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="pt-0.5">
                            <Switch
                              checked={isOn}
                              disabled={saveMatrixMutation.isPending}
                              onCheckedChange={(next) =>
                                setChannels(message, { webPush: next, email: next, whatsapp: next })
                              }
                              aria-label={message.label}
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-medium text-on-surface">{message.label}</p>
                              {customized && (
                                <Badge tone="info" size="sm">
                                  Your wording
                                </Badge>
                              )}
                              {!isOn && (
                                <Badge tone="neutral" size="sm">
                                  Off
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-on-surface-variant">
                              {message.hint}
                              {channels.whatsapp && channels.email && emailIsBackup(message.event) &&
                                ' Email only when WhatsApp cannot reach the customer.'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                          {CHANNELS.map(({ id, label, icon: Icon }) => {
                            const missing = id === 'whatsapp' ? !whatsappConnected : id === 'email' && emailPaused;
                            return (
                              <button
                                key={id}
                                type="button"
                                aria-pressed={channels[id]}
                                aria-label={`${message.label}: ${label}`}
                                disabled={saveMatrixMutation.isPending}
                                onClick={() => setChannels(message, { [id]: !channels[id] })}
                                className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors ${
                                  !channels[id]
                                    ? 'border-border bg-surface-container-low text-on-surface-variant line-through'
                                    : missing
                                      ? 'border-warning/35 bg-warning/10 text-warning'
                                      : 'border-success/35 bg-success/10 text-success'
                                }`}
                              >
                                <Icon className="size-3" aria-hidden />
                                {label}
                                {channels[id] && missing && (
                                  <AlertCircle
                                    className="size-3"
                                    aria-label={id === 'whatsapp' ? 'not connected' : 'paused'}
                                  />
                                )}
                              </button>
                            );
                          })}

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditing(message)}
                            disabled={!own}
                            aria-label={`Edit: ${message.label}`}
                            className="ml-1"
                          >
                            <Edit3 className="size-3.5" />
                            Edit
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </SectionCardBody>
            </SectionCard>
          );
        })}
      </div>

      {editing && (
        <MessageEditor
          message={editing}
          own={own?.[editing.event] ?? {}}
          business={{ name: tenant?.name, color: tenant?.branding?.primaryColor }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

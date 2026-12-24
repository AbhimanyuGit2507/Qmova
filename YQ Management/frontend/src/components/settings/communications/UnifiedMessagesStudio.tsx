import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Bell,
  Calendar,
  Edit3,
  ExternalLink,
  Loader2,
  Mail,
  MessageSquare,
  Moon,
  Receipt,
  RotateCcw,
  Save,
  Smartphone,
  AlertCircle,
} from 'lucide-react';
import { fetchApi } from '@/lib/api';
import {
  WHATSAPP_PER_VISIT,
  emailIsBackup,
  messageChannels,
  type MessageChannels,
  type MessageOverrides,
} from '@yq/shared';
import {
  LIFECYCLE_CATEGORIES,
  LIFECYCLE_MESSAGE_DEFS,
  MESSAGE_DETAILS,
  type LifecycleMessageDef,
} from '@/lib/customer-messages';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
  Switch,
  Tabs,
  Textarea,
} from '../../ui';

type Channel = 'webPush' | 'email' | 'whatsapp';
type EditorChannel = 'whatsapp' | 'email' | 'push';
const CHANNELS: { id: Channel; label: string; icon: typeof Bell }[] = [
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'webPush', label: 'Phone alert', icon: Bell },
];

interface OmnichannelResponse {
  whatsapp?: Array<{ key: string; content: string; active?: boolean; isActive?: boolean }>;
  emailOverrides?: Record<string, { subject?: string; customBody?: string }>;
  pushOverrides?: Record<string, { title?: string; body?: string }>;
  unifiedOverrides?: Record<string, { unifiedMode?: boolean; unifiedBody?: string }>;
}

interface EditorDraft {
  unifiedMode: boolean;
  unifiedBody: string;
  whatsappBody: string;
  emailSubject: string;
  emailBody: string;
  pushTitle: string;
  pushBody: string;
}

function interpolatePreview(text: string, vars: Record<string, string>): string {
  return String(text || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    return vars[key] !== undefined ? vars[key] : match;
  });
}

function resolveEventKeys(def: LifecycleMessageDef): string[] {
  return [def.templateKey, ...(def.aliases ?? [])];
}

function isEventCustomized(def: LifecycleMessageDef, templates?: OmnichannelResponse | null): boolean {
  if (!templates) return false;
  const keys = resolveEventKeys(def);
  for (const k of keys) {
    if (templates.unifiedOverrides?.[k]) return true;
    if (templates.emailOverrides?.[k]) return true;
    if (templates.pushOverrides?.[k]) return true;
    if (templates.whatsapp?.some((w) => w.key === k)) return true;
  }
  return false;
}

function buildEditorDraft(def: LifecycleMessageDef, templates?: OmnichannelResponse | null): EditorDraft {
  const keys = resolveEventKeys(def);
  const waMatch = templates?.whatsapp?.find((w) => keys.includes(w.key));
  const emailMatch = keys.map((k) => templates?.emailOverrides?.[k]).find(Boolean);
  const pushMatch = keys.map((k) => templates?.pushOverrides?.[k]).find(Boolean);
  const unifiedMatch = keys.map((k) => templates?.unifiedOverrides?.[k]).find(Boolean);

  return {
    unifiedMode: unifiedMatch?.unifiedMode ?? true,
    unifiedBody: unifiedMatch?.unifiedBody || def.unifiedBody,
    whatsappBody: waMatch?.content || def.whatsappBody,
    emailSubject: emailMatch?.subject || def.emailSubject,
    emailBody: emailMatch?.customBody || def.emailBody,
    pushTitle: pushMatch?.title || def.pushTitle,
    pushBody: pushMatch?.body || def.pushBody,
  };
}

export default function UnifiedMessagesStudio({
  initialEventKey,
}: {
  initialEventKey?: string;
} = {}) {
  const queryClient = useQueryClient();

  const initialDef = initialEventKey
    ? LIFECYCLE_MESSAGE_DEFS.find(
        (d) => d.templateKey === initialEventKey || d.id === initialEventKey || d.aliases?.includes(initialEventKey),
      ) ?? null
    : null;

  const [editingDef, setEditingDef] = useState<LifecycleMessageDef | null>(initialDef);
  const [draft, setDraft] = useState<EditorDraft>(() =>
    initialDef ? buildEditorDraft(initialDef) : buildEditorDraft(LIFECYCLE_MESSAGE_DEFS[0]),
  );
  const [draftHydratedFor, setDraftHydratedFor] = useState<string | null>(null);
  const [editorChannelTab, setEditorChannelTab] = useState<EditorChannel>('whatsapp');
  const [previewChannel, setPreviewChannel] = useState<EditorChannel>('whatsapp');

  const { data: matrix, isLoading: loadingMatrix } = useQuery<AnyFixMe>({
    queryKey: ['communication', 'matrix'],
    queryFn: () => fetchApi('/communication/matrix'),
  });

  const { data: templates, isLoading: loadingTemplates } = useQuery<OmnichannelResponse | null>({
    queryKey: ['omnichannel-templates'],
    queryFn: () => fetchApi<OmnichannelResponse>('/communication/templates/omnichannel'),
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

  // Hydrate initial modal draft once templates finish loading
  if (editingDef && templates && draftHydratedFor !== editingDef.templateKey) {
    setDraft(buildEditorDraft(editingDef, templates));
    setDraftHydratedFor(editingDef.templateKey);
  }

  const saveMatrixMutation = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      fetchApi('/communication/matrix', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (_, sent) => {
      queryClient.setQueryData(['communication', 'matrix'], (old: AnyFixMe) => ({ ...old, ...sent }));
      toast.success('Saved');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not save. Try again.'),
  });

  const saveTemplateMutation = useMutation({
    mutationFn: async () => {
      if (!editingDef) return;
      const body = draft.unifiedMode
        ? {
            unifiedMode: true,
            unifiedBody: draft.unifiedBody,
          }
        : {
            unifiedMode: false,
            whatsappBody: draft.whatsappBody,
            emailSubject: draft.emailSubject,
            emailBody: draft.emailBody,
            pushTitle: draft.pushTitle,
            pushBody: draft.pushBody,
          };
      return fetchApi(`/communication/templates/omnichannel/${encodeURIComponent(editingDef.templateKey)}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['omnichannel-templates'] });
      toast.success(`${editingDef?.title ?? 'Message'} saved`);
      setEditingDef(null);
      setDraftHydratedFor(null);
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not save the message. Try again.'),
  });

  const resetTemplateMutation = useMutation({
    mutationFn: async () => {
      if (!editingDef) return;
      return fetchApi(`/communication/templates/omnichannel/${encodeURIComponent(editingDef.templateKey)}`, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['omnichannel-templates'] });
      if (editingDef) {
        setDraft(buildEditorDraft(editingDef));
      }
      toast.success('Back to the standard message');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not go back to the standard message. Try again.'),
  });

  const openEditor = (def: LifecycleMessageDef) => {
    setEditingDef(def);
    setDraft(buildEditorDraft(def, templates));
    setDraftHydratedFor(templates ? def.templateKey : null);
    setEditorChannelTab('whatsapp');
    setPreviewChannel('whatsapp');
  };

  const insertToken = (token: string) => {
    if (draft.unifiedMode) {
      setDraft((d) => ({ ...d, unifiedBody: `${d.unifiedBody}${d.unifiedBody && !d.unifiedBody.endsWith(' ') ? ' ' : ''}${token}` }));
      return;
    }
    if (editorChannelTab === 'whatsapp') {
      setDraft((d) => ({ ...d, whatsappBody: `${d.whatsappBody} ${token}`.trimStart() }));
    } else if (editorChannelTab === 'email') {
      setDraft((d) => ({ ...d, emailBody: `${d.emailBody} ${token}`.trimStart() }));
    } else {
      setDraft((d) => ({ ...d, pushBody: `${d.pushBody} ${token}`.trimStart() }));
    }
  };

  const sampleVars = useMemo<Record<string, string>>(() => {
    const sample: Record<string, string> = {
      customerName: 'Lerato',
      ticketNumber: 'A-042',
      serviceName: 'your booking',
      venueName: tenant?.name || 'your business',
      dateTime: 'Dec 18, 10:30 AM',
      staffName: 'Naledi',
      roomName: 'Counter 3',
      queuePosition: '2',
      etaMinutes: '8',
      delayMinutes: '15',
      revisedTime: '10:45 AM',
      amountPaid: 'R 250.00',
      invoiceNumber: 'INV-0142',
      stepName: 'Payment',
      trackingUrl: 'https://qmova.yqbuddy.com/…',
    };
    // Names used in messages saved before.
    return { ...sample, patientName: sample.customerName, trackingLink: sample.trackingUrl };
  }, [tenant?.name]);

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

  const setChannels = (def: LifecycleMessageDef, patch: Partial<MessageChannels>) =>
    saveMatrixMutation.mutate({
      eventOverrides: {
        ...overrides,
        [def.templateKey]: { channels: { ...messageChannels(matrix, def.templateKey), ...patch } },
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
                  Your turn, running late, forms and payments. Everything else goes by email.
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

      {loadingTemplates ? (
        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
          <Loader2 className="size-3.5 animate-spin" />
          Loading your messages…
        </div>
      ) : null}

      <div className="space-y-5">
        {LIFECYCLE_CATEGORIES.map((category) => {
          const defs = LIFECYCLE_MESSAGE_DEFS.filter((d) => d.category === category.id);
          return (
            <SectionCard key={category.id}>
              <SectionCardHeader
                title={category.label}
                description={category.description}
              />
              <SectionCardBody className="p-0">
                <ul className="divide-y divide-border">
                  {defs.map((def) => {
                    const channels = messageChannels(matrix, def.templateKey);
                    const isOn = CHANNELS.some((ch) => channels[ch.id]);
                    const customized = isEventCustomized(def, templates);

                    return (
                      <li
                        key={def.id}
                        className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="pt-0.5">
                            <Switch
                              checked={isOn}
                              disabled={saveMatrixMutation.isPending}
                              onCheckedChange={(next) =>
                                setChannels(def, { webPush: next, email: next, whatsapp: next })
                              }
                              aria-label={def.title}
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-medium text-on-surface">{def.title}</p>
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
                              {def.description}
                              {channels.whatsapp && channels.email && emailIsBackup(def.templateKey) &&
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
                                aria-label={`${def.title}: ${label}`}
                                disabled={saveMatrixMutation.isPending}
                                onClick={() => setChannels(def, { [id]: !channels[id] })}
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
                            onClick={() => openEditor(def)}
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

      <Dialog
        open={Boolean(editingDef)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingDef(null);
            setDraftHydratedFor(null);
          }
        }}
        size="2xl"
        flush
      >
        <DialogHeader>
          <div className="min-w-0 pr-6">
            <DialogTitle>{editingDef?.title}</DialogTitle>
            <DialogDescription>{editingDef?.description}</DialogDescription>
          </div>
          <DialogClose />
        </DialogHeader>

        <DialogBody className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {editingDef && !isEventCustomized(editingDef, templates) && (
            <Notice tone="info" className="lg:col-span-12">
              Customers now get Qmova&apos;s standard message. The text below is a starting point: once
              you save it, it is used instead.
            </Notice>
          )}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Tabs
                variant="pills"
                value={draft.unifiedMode ? 'unified' : 'per-channel'}
                onChange={(v) => setDraft((d) => ({ ...d, unifiedMode: v === 'unified' }))}
                items={[
                  { id: 'unified', label: 'Same text everywhere' },
                  { id: 'per-channel', label: 'Different per channel' },
                ]}
              />
            </div>

            {draft.unifiedMode ? (
              <div className="space-y-3">
                <Field
                  label="Message"
                  hint="Used for WhatsApp, email and phone alerts."
                >
                  <Textarea
                    rows={7}
                    value={draft.unifiedBody}
                    onChange={(e) => setDraft((d) => ({ ...d, unifiedBody: e.target.value }))}
                    className="font-sans text-sm"
                  />
                </Field>
                {editingDef?.hasCalendarInvite && (
                  <Notice tone="info">
                    The email also has a calendar invite.
                  </Notice>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <Tabs
                  variant="underline"
                  value={editorChannelTab}
                  onChange={(v) => {
                    const ch = v as EditorChannel;
                    setEditorChannelTab(ch);
                    setPreviewChannel(ch);
                  }}
                  items={[
                    { id: 'whatsapp', label: 'WhatsApp' },
                    { id: 'email', label: 'Email' },
                    { id: 'push', label: 'Phone alert' },
                  ]}
                />

                {editorChannelTab === 'whatsapp' && (
                  <Field
                    label="WhatsApp message"
                    hint="Use *bold* for emphasis and blank lines for clean spacing."
                  >
                    <Textarea
                      rows={6}
                      value={draft.whatsappBody}
                      onChange={(e) => setDraft((d) => ({ ...d, whatsappBody: e.target.value }))}
                      className="text-sm"
                    />
                  </Field>
                )}

                {editorChannelTab === 'email' && (
                  <div className="space-y-3">
                    <Field label="Email subject">
                      <Input
                        value={draft.emailSubject}
                        onChange={(e) => setDraft((d) => ({ ...d, emailSubject: e.target.value }))}
                      />
                    </Field>
                    <Field
                      label="Email text"
                      hint={
                        editingDef?.hasCalendarInvite
                          ? 'Your logo and colour are added, and a calendar invite.'
                          : 'Your logo and colour are added.'
                      }
                    >
                      <Textarea
                        rows={6}
                        value={draft.emailBody}
                        onChange={(e) => setDraft((d) => ({ ...d, emailBody: e.target.value }))}
                        className="text-sm"
                      />
                    </Field>
                  </div>
                )}

                {editorChannelTab === 'push' && (
                  <div className="space-y-3">
                    <Field label="Title">
                      <Input
                        value={draft.pushTitle}
                        onChange={(e) => setDraft((d) => ({ ...d, pushTitle: e.target.value }))}
                      />
                    </Field>
                    <Field label="Text">
                      <Textarea
                        rows={3}
                        value={draft.pushBody}
                        onChange={(e) => setDraft((d) => ({ ...d, pushBody: e.target.value }))}
                      />
                    </Field>
                  </div>
                )}

              </div>
            )}

            {editingDef?.recommendedVars?.length ? (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-on-surface-variant">Add a detail</p>
                <div className="flex flex-wrap gap-1.5">
                  {editingDef.recommendedVars.map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => insertToken(token)}
                      className="min-h-9 rounded-md border border-border bg-surface-container-low px-2.5 text-xs text-primary hover:bg-primary/10"
                    >
                      {MESSAGE_DETAILS[token] ?? token}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-surface-container-low p-4 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                <Smartphone className="size-3.5" />
                Example
              </span>
              <div className="flex items-center gap-1">
                {(['whatsapp', 'email', 'push'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setPreviewChannel(ch)}
                    className={`min-h-9 rounded-md px-2.5 text-xs font-medium transition-colors ${
                      previewChannel === ch
                        ? 'bg-primary text-white'
                        : 'text-on-surface-variant hover:bg-card'
                    }`}
                  >
                    {ch === 'whatsapp' ? 'WhatsApp' : ch === 'email' ? 'Email' : 'Phone alert'}
                  </button>
                ))}
              </div>
            </div>

            {previewChannel === 'whatsapp' && (
              <div className="rounded-xl border border-border bg-[#efeae2] p-3.5 text-zinc-900 shadow-inner dark:bg-zinc-900 dark:text-zinc-100">
                <div className="max-w-[92%] rounded-xl rounded-tl-xs bg-white p-3 text-xs leading-relaxed shadow-xs dark:bg-zinc-800">
                  <p className="mb-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {tenant?.name || 'Your Business'}
                  </p>
                  <p className="whitespace-pre-wrap break-words">
                    {interpolatePreview(draft.unifiedMode ? draft.unifiedBody : draft.whatsappBody, sampleVars)}
                  </p>
                  <p className="mt-1.5 text-right text-[10px] text-zinc-400">10:30 AM ✓✓</p>
                </div>
              </div>
            )}

            {previewChannel === 'email' && (
              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                <div
                  className="px-4 py-2.5 text-xs font-semibold text-white"
                  style={{ backgroundColor: tenant?.branding?.brandColor || '#2563eb' }}
                >
                  {tenant?.name || 'Your Business'}
                </div>
                <div className="space-y-2 p-4 text-xs">
                  <p className="font-semibold text-on-surface">
                    {interpolatePreview(
                      draft.unifiedMode ? editingDef?.emailSubject || draft.emailSubject : draft.emailSubject,
                      sampleVars,
                    )}
                  </p>
                  <p className="whitespace-pre-wrap break-words leading-relaxed text-on-surface-variant">
                    {interpolatePreview(draft.unifiedMode ? draft.unifiedBody : draft.emailBody, sampleVars)}
                  </p>
                  {editingDef?.hasCalendarInvite && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-container-low px-2.5 py-1 text-[11px] font-medium text-on-surface">
                      <Calendar className="size-3 text-primary" />
                      Calendar invite
                    </div>
                  )}
                </div>
              </div>
            )}

            {previewChannel === 'push' && (
              <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm">
                <div className="flex items-start gap-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    <Bell className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <p className="truncate text-xs font-semibold text-on-surface">
                        {interpolatePreview(
                          draft.unifiedMode ? editingDef?.pushTitle || draft.pushTitle : draft.pushTitle,
                          sampleVars,
                        )}
                      </p>
                      <span className="text-[10px] text-on-surface-variant">now</span>
                    </div>
                    <p className="mt-0.5 line-clamp-3 text-xs text-on-surface-variant">
                      {interpolatePreview(draft.unifiedMode ? draft.unifiedBody : draft.pushBody, sampleVars)}
                    </p>
                  </div>
                </div>
              </div>
            )}

          </div>
        </DialogBody>

        <DialogFooter className="justify-between">
          <Button
            type="button"
            variant="ghost"
            disabled={
              resetTemplateMutation.isPending ||
              saveTemplateMutation.isPending ||
              !(editingDef && isEventCustomized(editingDef, templates))
            }
            onClick={() => resetTemplateMutation.mutate()}
          >
            {resetTemplateMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RotateCcw className="size-4" />
            )}
            Use the standard message
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setEditingDef(null);
                setDraftHydratedFor(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saveTemplateMutation.isPending}
              onClick={() => saveTemplateMutation.mutate()}
            >
              {saveTemplateMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save message
            </Button>
          </div>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
